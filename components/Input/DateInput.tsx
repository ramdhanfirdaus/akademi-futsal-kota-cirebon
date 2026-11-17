import React from "react";
import { LucideIcon } from "lucide-react";
import DateText from "./DateText";

interface DateInputProps {
    value: string;
    onChange: (value: string) => void;

    label?: string;
    icon?: LucideIcon;
    iconPosition?: "left" | "right";

    min?: string;
    max?: string;
}

export default function DateInput({
    value,
    onChange,
    label,
    icon: Icon,
    iconPosition = "left",
    min,
    max,
}: DateInputProps) {
    return (
        <>
            {label && (
                <label className="font-bold flex items-center gap-2">
                    {Icon && iconPosition === "left" && (
                        <Icon size={16} />
                    )}
                    {label}
                    {Icon && iconPosition === "right" && (
                        <Icon size={16} />
                    )}
                </label>
            )}

            {/* DD/MM/YYYY whatever the browser language; min/max are enforced by the caller. */}
            <DateText value={value} onChange={onChange} aria-label={label} />
        </>
    );
}
