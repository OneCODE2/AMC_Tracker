"use client";

import { Description, Field, Input, Label } from "@headlessui/react";
import { XCircle } from "lucide-react";
import type { ChangeEvent, FocusEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function TextField({
  appearance = "standard",
  label,
  isRequired = false,
  description,
  errorMessage,
  hasError = false,
  isDisabled = false,
  isReadOnly = false,
  isClearable = false,
  isCompact = false,
  elemBeforeInput,
  elemAfterInput,
  name,
  type = "text",
  placeholder,
  value,
  onChange,
  onBlur,
  onFocus,
  className,
  autoComplete,
  testId,
}: {
  appearance?: "standard" | "subtle" | "none";
  label?: string;
  isRequired?: boolean;
  description?: string;
  errorMessage?: string;
  hasError?: boolean;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  isClearable?: boolean;
  isCompact?: boolean;
  elemBeforeInput?: ReactNode;
  elemAfterInput?: ReactNode;
  name?: string;
  type?: string;
  placeholder?: string;
  value?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
  className?: string;
  autoComplete?: string;
  testId?: string;
}) {
  const showError = hasError || Boolean(errorMessage);

  const wrapperAppearance =
    appearance === "none"
      ? "bg-transparent border-transparent"
      : appearance === "subtle"
        ? "bg-transparent border border-transparent hover:bg-ds-background-input-hovered focus-within:bg-ds-background-input focus-within:border-ds-border-focused"
        : "bg-ds-background-input border border-ds-border-input hover:bg-ds-background-input-hovered focus-within:bg-ds-background-input-pressed focus-within:border-ds-border-focused";

  return (
    <Field disabled={isDisabled} className={cn("flex flex-col gap-ds-space-050", className)}>
      {label && (
        <Label className="text-[12px] font-semibold leading-4 text-ds-text-subtle">
          {label}
          {isRequired && <span className="ml-0.5 text-ds-text-danger">*</span>}
        </Label>
      )}
      <div
        className={cn(
          "flex items-center gap-ds-space-075 rounded-ds-border-radius-100 transition-colors duration-small",
          isCompact ? "h-8 px-ds-space-100" : "h-10 px-ds-space-100",
          wrapperAppearance,
          showError && "!border-ds-border-danger",
          isDisabled && "opacity-60 bg-ds-background-disabled",
        )}
      >
        {elemBeforeInput && <span className="text-ds-icon-subtle shrink-0">{elemBeforeInput}</span>}
        <Input
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          onFocus={onFocus}
          readOnly={isReadOnly}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={isRequired}
          data-testid={testId}
          className="w-full min-w-0 bg-transparent text-[14px] text-ds-text placeholder:text-ds-text-subtlest focus:outline-none"
        />
        {isClearable && value && !isReadOnly && !isDisabled && (
          <button
            type="button"
            aria-label="Clear input"
            onClick={() => {
              if (!onChange) return;
              onChange({ target: { value: "", name: name ?? "" } } as ChangeEvent<HTMLInputElement>);
            }}
            className="text-ds-icon-subtle hover:text-ds-text shrink-0"
          >
            <XCircle className="h-4 w-4" />
          </button>
        )}
        {elemAfterInput && <span className="text-ds-icon-subtle shrink-0">{elemAfterInput}</span>}
      </div>
      {description && !showError && (
        <Description className="text-[12px] leading-4 text-ds-text-subtle">{description}</Description>
      )}
      {errorMessage && (
        <p role="alert" className="text-[12px] leading-4 text-ds-text-danger">
          {errorMessage}
        </p>
      )}
    </Field>
  );
}
