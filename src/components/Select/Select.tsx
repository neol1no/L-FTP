import type { SelectHTMLAttributes } from "react";
import { Icon } from "../Icon";
import styles from "./Select.module.css";

interface SelectProps<T extends string | number> extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  "value" | "onChange"
> {
  value: T;
  options: readonly { value: T; label: string }[];
  label: string;
  onChange: (value: T) => void;
}

export function Select<T extends string | number>({
  value,
  options,
  label,
  onChange,
  ...rest
}: SelectProps<T>) {
  return (
    <span className={styles.wrap}>
      <select
        className={styles.select}
        aria-label={label}
        value={String(value)}
        onChange={(event) => {
          const chosen = options.find(
            (option) => String(option.value) === event.target.value,
          );
          if (chosen) {
            onChange(chosen.value);
          }
        }}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={String(option.value)}>
            {option.label}
          </option>
        ))}
      </select>
      <Icon name="chevron-down" size={14} className={styles.chevron} />
    </span>
  );
}
