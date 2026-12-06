//! The transfer queue. Each transfer runs on its own FTP connection, so
//! pausing or cancelling one never disturbs the browsing session or the
//! other transfers.

use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use tokio::sync::watch;

use super::model::{Direction, EventSink, Job, ProgressUpdate, TransferInfo, TransferStatus};
use super::paths::part_path;
use super::queue_store::SavedTransfer;
use crate::error::AppError;
use crate::ftp::file_io::{Finished, Signal};
use crate::ftp::session::FtpSession;

const PROGRESS_INTERVAL: Duration = Duration::from_millis(100);
const CONNECTION_LIMIT_BACKOFF: Duration = Duration::from_secs(2);
const MAX_CONNECTION_LIMIT_RETRIES: u32 = 5;
const SPEED_SMOOTHING: f64 = 0.3;
const RETRY_BACKOFF: Duration = Duration::from_secs(3);

struct Entry {
    job: Job,
    info: TransferInfo,
    signal: Option<watch::Sender<Signal>>,
    bytes_done: Arc<AtomicU64>,
    /// A partial file from this app's own earlier attempt exists and may be continued.
    resumable: bool,
    limit_retries: u32,
    automatic_retries: u32,
    last_sample: (Instant, u64),
    smoothed_speed: f64,
}

#[derive(Default)]
struct State {
    entries: Vec<Entry>,
    next_id: u64,
    ticker_running: bool,
}

struct Inner {
    sink: Arc<dyn EventSink>,
    state: Mutex<State>,
    concurrency: AtomicUsize,
    resume: AtomicBool,
    /// Total bytes per second across all transfers, 0 for no limit.
    speed_limit: AtomicU64,
    automatic_retries: AtomicU32,
}

#[derive(Clone)]
pub struct TransferEngine {
    inner: Arc<Inner>,
}

fn lock(state: &Mutex<State>) -> MutexGuard<'_, State> {
    // A panic while holding the lock leaves plain data behind, so carry on.
    state
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

impl Entry {
    fn refresh_bytes(&mut self) {
        self.info.bytes_done = self.bytes_done.load(Ordering::Relaxed);
    }

    fn reset_speed(&mut self) {
        self.smoothed_speed = 0.0;
        self.info.bytes_per_second = 0;
    }
}

impl TransferEngine {
    pub fn new(sink: Arc<dyn EventSink>, concurrency: usize) -> Self {
        Self {
            inner: Arc::new(Inner {
                sink,
                state: Mutex::new(State::default()),
                concurrency: AtomicUsize::new(concurrency.max(1)),
                resume: AtomicBool::new(true),
                speed_limit: AtomicU64::new(0),
                automatic_retries: AtomicU32::new(0),
            }),
        }
    }

    pub fn set_concurrency(&self, limit: usize) {
        self.inner
            .concurrency
            .store(limit.max(1), Ordering::Relaxed);
        pump(&self.inner);
    }

    /// When off, a transfer that was stopped starts again from the beginning.
    pub fn set_resume(&self, resume: bool) {
        self.inner.resume.store(resume, Ordering::Relaxed);
    }

    /// Kilobytes per second shared by all running transfers, 0 for no limit.
    pub fn set_speed_limit(&self, kilobytes_per_second: u32) {
        self.inner
            .speed_limit
            .store(u64::from(kilobytes_per_second) * 1024, Ordering::Relaxed);
    }

    /// How often a transfer that lost its connection is started again by itself.
    pub fn set_automatic_retries(&self, attempts: u32) {
        self.inner
            .automatic_retries
            .store(attempts, Ordering::Relaxed);
    }

    /// Applies the preferences that change how transfers run.
    pub fn apply_settings(&self, settings: &crate::settings::Settings) {
        self.set_concurrency(usize::from(settings.concurrent_transfers));
        self.set_resume(settings.resume_transfers);
        self.set_speed_limit(settings.speed_limit_kbps);
        self.set_automatic_retries(u32::from(settings.retry_attempts));
    }

    pub fn concurrency(&self) -> usize {
        self.inner.concurrency.load(Ordering::Relaxed)
    }

    /// The transfers that would have to run again after a restart.
    pub fn unfinished(&self) -> Vec<SavedTransfer> {
        lock(&self.inner.state)
            .entries
            .iter()
            .filter(|entry| {
                !matches!(
                    entry.info.status,
                    TransferStatus::Done | TransferStatus::Cancelled
                )
            })
            .map(|entry| SavedTransfer {
                server_id: entry.job.params.server_id.clone(),
                direction: entry.job.direction,
                local_path: entry.job.local_path.clone(),
                remote_path: entry.job.remote_path.clone(),
                name: entry.job.name.clone(),
                destination: entry.job.destination.clone(),
                bytes_total: entry.job.bytes_total,
            })
            .collect()
    }

    /// Queues transfers from an earlier run. Their partial files are continued.
    pub fn enqueue_saved(&self, jobs: Vec<Job>) -> Vec<u64> {
        self.enqueue_with(jobs, true)
    }

    pub fn snapshot(&self) -> Vec<TransferInfo> {
        let mut state = lock(&self.inner.state);
        state
            .entries
            .iter_mut()
            .map(|entry| {
                entry.refresh_bytes();
                entry.info.clone()
            })
            .collect()
    }

    pub fn enqueue(&self, jobs: Vec<Job>) -> Vec<u64> {
        self.enqueue_with(jobs, false)
    }

    fn enqueue_with(&self, jobs: Vec<Job>, resumable: bool) -> Vec<u64> {
        let created: Vec<TransferInfo> = {
            let mut state = lock(&self.inner.state);
            jobs.into_iter()
                .map(|job| {
                    state.next_id += 1;
                    let info = TransferInfo {
                        id: state.next_id,
                        session_id: job.session_id.clone(),
                        direction: job.direction,
                        name: job.name.clone(),
                        destination: job.destination.clone(),
                        bytes_done: 0,
                        bytes_total: job.bytes_total,
                        bytes_per_second: 0,
                        status: TransferStatus::Queued,
                        error: None,
                    };
                    state.entries.push(Entry {
                        job,
                        info: info.clone(),
                        signal: None,
                        bytes_done: Arc::new(AtomicU64::new(0)),
                        resumable,
                        limit_retries: 0,
                        automatic_retries: 0,
                        last_sample: (Instant::now(), 0),
                        smoothed_speed: 0.0,
                    });
                    info
                })
                .collect()
        };
        for info in &created {
            self.inner.sink.updated(info);
        }
        pump(&self.inner);
        created.iter().map(|info| info.id).collect()
    }

    /// Stops an active transfer, keeping its partial file so it can continue.
    pub fn pause(&self, id: u64) {
        let changed = change(&self.inner, id, |entry| match entry.info.status {
            TransferStatus::Active => {
                if let Some(signal) = &entry.signal {
                    let _ = signal.send(Signal::Pause);
                }
                false
            }
            TransferStatus::Queued => {
                entry.info.status = TransferStatus::Paused;
                true
            }
            _ => false,
        });
        if changed {
            pump(&self.inner);
        }
    }

    pub fn resume(&self, id: u64) {
        change(&self.inner, id, |entry| {
            if entry.info.status == TransferStatus::Paused {
                entry.info.status = TransferStatus::Queued;
                true
            } else {
                false
            }
        });
        pump(&self.inner);
    }

    pub fn cancel(&self, id: u64) {
        let mut to_clean = None;
        change(&self.inner, id, |entry| match entry.info.status {
            TransferStatus::Active => {
                if let Some(signal) = &entry.signal {
                    let _ = signal.send(Signal::Cancel);
                }
                false
            }
            TransferStatus::Queued | TransferStatus::Paused => {
                entry.info.status = TransferStatus::Cancelled;
                // Only a transfer that already wrote something has a partial file to remove.
                if entry.resumable {
                    to_clean = Some(entry.job.clone());
                }
                entry.resumable = false;
                true
            }
            _ => false,
        });
        if let Some(job) = to_clean {
            tokio::spawn(clean_up_partial(job));
        }
        pump(&self.inner);
    }

    /// Queues a failed or cancelled transfer again. A failed one continues from its partial file.
    pub fn retry(&self, id: u64) {
        change(&self.inner, id, |entry| match entry.info.status {
            TransferStatus::Failed => {
                entry.info.status = TransferStatus::Queued;
                entry.info.error = None;
                entry.limit_retries = 0;
                entry.automatic_retries = 0;
                true
            }
            TransferStatus::Cancelled => {
                entry.info.status = TransferStatus::Queued;
                entry.info.error = None;
                entry.resumable = false;
                entry.bytes_done.store(0, Ordering::Relaxed);
                entry.limit_retries = 0;
                true
            }
            _ => false,
        });
        pump(&self.inner);
    }

    pub fn pause_all(&self) {
        for id in self
            .ids_with(|status| matches!(status, TransferStatus::Active | TransferStatus::Queued))
        {
            self.pause(id);
        }
    }

    pub fn resume_all(&self) {
        for id in self.ids_with(|status| status == TransferStatus::Paused) {
            self.resume(id);
        }
    }

    /// Removes finished, failed and cancelled rows from the list.
    pub fn clear_finished(&self) {
        let mut state = lock(&self.inner.state);
        state.entries.retain(|entry| {
            !matches!(
                entry.info.status,
                TransferStatus::Done | TransferStatus::Cancelled
            )
        });
    }

    fn ids_with(&self, wanted: impl Fn(TransferStatus) -> bool) -> Vec<u64> {
        lock(&self.inner.state)
            .entries
            .iter()
            .filter(|entry| wanted(entry.info.status))
            .map(|entry| entry.info.id)
            .collect()
    }
}

/// Applies `edit` to one entry and reports the new state if it returned true.
fn change(inner: &Arc<Inner>, id: u64, edit: impl FnOnce(&mut Entry) -> bool) -> bool {
    let updated = {
        let mut state = lock(&inner.state);
        let Some(entry) = state.entries.iter_mut().find(|entry| entry.info.id == id) else {
            return false;
        };
        if edit(entry) {
            entry.refresh_bytes();
            Some(entry.info.clone())
        } else {
            None
        }
    };
    match updated {
        Some(info) => {
            inner.sink.updated(&info);
            true
        }
        None => false,
    }
}

struct Started {
    id: u64,
    job: Job,
    signal: watch::Receiver<Signal>,
    bytes_done: Arc<AtomicU64>,
    resumable: bool,
}

/// Starts queued transfers until the concurrency limit is reached.
fn pump(inner: &Arc<Inner>) {
    let (started, infos, needs_ticker) = {
        let mut state = lock(&inner.state);
        let limit = inner.concurrency.load(Ordering::Relaxed);
        let active = state
            .entries
            .iter()
            .filter(|entry| entry.info.status == TransferStatus::Active)
            .count();
        let mut started = Vec::new();
        let mut infos = Vec::new();
        for entry in state
            .entries
            .iter_mut()
            .filter(|entry| entry.info.status == TransferStatus::Queued)
            .take(limit.saturating_sub(active))
        {
            let (sender, receiver) = watch::channel(Signal::Run);
            entry.signal = Some(sender);
            entry.info.status = TransferStatus::Active;
            entry.info.error = None;
            entry.last_sample = (Instant::now(), entry.bytes_done.load(Ordering::Relaxed));
            started.push(Started {
                id: entry.info.id,
                job: entry.job.clone(),
                signal: receiver,
                bytes_done: Arc::clone(&entry.bytes_done),
                resumable: entry.resumable,
            });
            infos.push(entry.info.clone());
        }
        let needs_ticker = !state.ticker_running && (active > 0 || !started.is_empty());
        if needs_ticker {
            state.ticker_running = true;
        }
        (started, infos, needs_ticker)
    };
    for info in &infos {
        inner.sink.updated(info);
    }
    for transfer in started {
        tokio::spawn(run(Arc::clone(inner), transfer));
    }
    if needs_ticker {
        tokio::spawn(report_progress(Arc::clone(inner)));
    }
}

async fn report_progress(inner: Arc<Inner>) {
    loop {
        tokio::time::sleep(PROGRESS_INTERVAL).await;
        let updates: Vec<ProgressUpdate> = {
            let mut state = lock(&inner.state);
            let updates: Vec<ProgressUpdate> = state
                .entries
                .iter_mut()
                .filter(|entry| entry.info.status == TransferStatus::Active)
                .map(|entry| {
                    let bytes = entry.bytes_done.load(Ordering::Relaxed);
                    let (sampled_at, sampled_bytes) = entry.last_sample;
                    let seconds = sampled_at.elapsed().as_secs_f64().max(0.001);
                    let instant = bytes.saturating_sub(sampled_bytes) as f64 / seconds;
                    entry.smoothed_speed = if entry.smoothed_speed == 0.0 {
                        instant
                    } else {
                        entry.smoothed_speed * (1.0 - SPEED_SMOOTHING) + instant * SPEED_SMOOTHING
                    };
                    entry.last_sample = (Instant::now(), bytes);
                    entry.info.bytes_done = bytes;
                    entry.info.bytes_per_second = entry.smoothed_speed as u64;
                    ProgressUpdate {
                        id: entry.info.id,
                        bytes_done: bytes,
                        bytes_per_second: entry.info.bytes_per_second,
                    }
                })
                .collect();
            if updates.is_empty() {
                state.ticker_running = false;
                return;
            }
            updates
        };
        inner.sink.progress(&updates);
    }
}

async fn run(inner: Arc<Inner>, mut transfer: Started) {
    let outcome = execute(
        &transfer.job,
        &mut transfer.signal,
        &transfer.bytes_done,
        transfer.resumable && inner.resume.load(Ordering::Relaxed),
        share_of_speed_limit(&inner),
    )
    .await;
    let mut retry_after = None;
    let mut backoff = None;
    let mut cleanup = None;
    change(&inner, transfer.id, |entry| {
        entry.signal = None;
        entry.reset_speed();
        match &outcome {
            Ok(Finished::Completed { bytes }) => {
                entry.info.status = TransferStatus::Done;
                entry.info.bytes_total = *bytes;
                entry.bytes_done.store(*bytes, Ordering::Relaxed);
                entry.resumable = false;
            }
            Ok(Finished::Interrupted(Signal::Cancel)) => {
                entry.info.status = TransferStatus::Cancelled;
                entry.resumable = false;
                cleanup = Some(entry.job.clone());
            }
            Ok(Finished::Interrupted(_)) => {
                entry.info.status = TransferStatus::Paused;
                entry.resumable = entry.bytes_done.load(Ordering::Relaxed) > 0;
            }
            Err(error)
                if error.is_connection_limit()
                    && entry.limit_retries < MAX_CONNECTION_LIMIT_RETRIES =>
            {
                entry.limit_retries += 1;
                entry.info.status = TransferStatus::Queued;
                retry_after = Some(CONNECTION_LIMIT_BACKOFF);
            }
            Err(error)
                if error.is_connection_problem()
                    && entry.automatic_retries
                        < inner.automatic_retries.load(Ordering::Relaxed) =>
            {
                entry.automatic_retries += 1;
                entry.info.status = TransferStatus::Queued;
                entry.resumable = entry.bytes_done.load(Ordering::Relaxed) > 0;
                backoff = Some(RETRY_BACKOFF * entry.automatic_retries);
            }
            Err(error) => {
                entry.info.status = TransferStatus::Failed;
                entry.info.error = Some(error.to_string());
                entry.resumable = entry.bytes_done.load(Ordering::Relaxed) > 0;
            }
        }
        true
    });
    if let Some(job) = cleanup {
        clean_up_partial(job).await;
    }
    if let Some(delay) = retry_after {
        // The server is limiting connections, so use fewer of them from now on.
        let current = inner.concurrency.load(Ordering::Relaxed);
        inner
            .concurrency
            .store(current.saturating_sub(1).max(1), Ordering::Relaxed);
        tokio::time::sleep(delay).await;
    }
    if let Some(delay) = backoff {
        tokio::time::sleep(delay).await;
    }
    pump(&inner);
}

/// Each running transfer gets an equal part of the total limit.
fn share_of_speed_limit(inner: &Inner) -> u64 {
    let total = inner.speed_limit.load(Ordering::Relaxed);
    let sharing = inner.concurrency.load(Ordering::Relaxed).max(1) as u64;
    if total == 0 {
        0
    } else {
        (total / sharing).max(1024)
    }
}

async fn execute(
    job: &Job,
    signal: &mut watch::Receiver<Signal>,
    bytes_done: &AtomicU64,
    resumable: bool,
    rate_limit: u64,
) -> Result<Finished, AppError> {
    let mut session = FtpSession::connect((*job.params).clone()).await?;
    session.set_rate_limit(rate_limit);
    let mut report = |bytes: u64| bytes_done.store(bytes, Ordering::Relaxed);
    let outcome = match job.direction {
        Direction::Download => download(&mut session, job, signal, &mut report, resumable).await,
        Direction::Upload => upload(&mut session, job, signal, &mut report, resumable).await,
    };
    if matches!(outcome, Ok(Finished::Completed { .. })) {
        session.disconnect().await;
    }
    outcome
}

async fn download(
    session: &mut FtpSession,
    job: &Job,
    signal: &mut watch::Receiver<Signal>,
    report: &mut (impl FnMut(u64) + Send),
    resumable: bool,
) -> Result<Finished, AppError> {
    let part = part_path(&job.local_path);
    if let Some(folder) = job.local_path.parent() {
        tokio::fs::create_dir_all(folder)
            .await
            .map_err(|error| AppError::Local {
                path: folder.display().to_string(),
                reason: error.to_string(),
            })?;
    }
    let resume_from = if resumable {
        tokio::fs::metadata(&part)
            .await
            .map(|m| m.len())
            .unwrap_or(0)
    } else {
        // A leftover from some earlier run is not ours to continue.
        let _ = tokio::fs::remove_file(&part).await;
        0
    };
    let finished = session
        .download(&job.remote_path, &part, resume_from, signal, report)
        .await?;
    let Finished::Completed { bytes } = finished else {
        return Ok(finished);
    };
    if let Some(size) = session.file_size(&job.remote_path).await? {
        if size != bytes {
            return Err(AppError::SizeMismatch);
        }
    }
    tokio::fs::rename(&part, &job.local_path)
        .await
        .map_err(|error| AppError::Local {
            path: job.local_path.display().to_string(),
            reason: error.to_string(),
        })?;
    Ok(Finished::Completed { bytes })
}

async fn upload(
    session: &mut FtpSession,
    job: &Job,
    signal: &mut watch::Receiver<Signal>,
    report: &mut (impl FnMut(u64) + Send),
    resumable: bool,
) -> Result<Finished, AppError> {
    let local_size = tokio::fs::metadata(&job.local_path)
        .await
        .map_err(|error| AppError::Local {
            path: job.local_path.display().to_string(),
            reason: error.to_string(),
        })?
        .len();
    let resume_from = if resumable {
        session
            .file_size(&job.remote_path)
            .await?
            .filter(|size| *size < local_size)
            .unwrap_or(0)
    } else {
        0
    };
    let finished = session
        .upload(
            &job.local_path,
            &job.remote_path,
            resume_from,
            signal,
            report,
        )
        .await?;
    let Finished::Completed { bytes } = finished else {
        return Ok(finished);
    };
    if session.file_size(&job.remote_path).await? != Some(bytes) {
        return Err(AppError::SizeMismatch);
    }
    Ok(finished)
}

/// Removes what a cancelled transfer left behind. Best effort: the user
/// already cancelled, so a failure here has nobody to tell.
async fn clean_up_partial(job: Job) {
    match job.direction {
        Direction::Download => {
            let _ = tokio::fs::remove_file(part_path(&job.local_path)).await;
        }
        Direction::Upload => {
            if let Ok(mut session) = FtpSession::connect((*job.params).clone()).await {
                let _ = session.remove_file(&job.remote_path).await;
                session.disconnect().await;
            }
        }
    }
}
