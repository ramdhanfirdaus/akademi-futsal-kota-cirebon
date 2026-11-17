import React from "react";
import DateText from "../Input/DateText";

/** Labelled DD/MM/YYYY (or MM/YYYY) field in the same style as FormInput. */
export default function FormDate({
    label,
    required,
    value,
    onChange,
    mode = "date",
    hint,
}: {
    label: string;
    required?: boolean;
    value: string;
    onChange: (value: string) => void;
    mode?: "date" | "month";
    hint?: string;
}) {
    const id = React.useId();
    return (
        <div className="space-y-1">
            <label htmlFor={id} className="text-sm font-black uppercase px-2">
                {label}
                {required && <span className="text-red-500"> *</span>}
            </label>
            <DateText id={id} value={value} onChange={onChange} mode={mode} required={required} />
            {hint && <p className="px-2 text-xs text-slate-500">{hint}</p>}
        </div>
    );
}
