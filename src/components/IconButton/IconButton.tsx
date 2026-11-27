import type { ButtonHTMLAttributes } from "react";
import { Icon, type IconName } from "../Icon";
import styles from "./IconButton.module.css";

interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> {
  icon: IconName;
  label: string;
  iconSize?: number;
}

export function IconButton({
  icon,
  label,
  iconSize,
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={[styles.button, className].filter(Boolean).join(" ")}
      {...rest}
    >
      <Icon name={icon} size={iconSize} />
    </button>
  );
}
