import React from "react";
import {
    BaseModal,
    BaseButton,
    FormInput,
    FormSelect,
    FormTextarea,
    FormCheckbox,
    FormDate,
    StudentPhotoPicker,
    type PhotoChange
} from "@/components";

interface StudentFormClass {
    id?: number;
    username?: string;
    password?: string;
    photo_url?: string | null;
    /** Pending photo change, saved together with the form. */
    photo_change?: PhotoChange;
    name?: string;
    nickname?: string;
    birth_place?: string;
    birth_date?: string;
    gender?: string;
    address?: string;
    blood_type?: string;
    disease_history?: string;
    school?: string | null;
    class_id?: number;
    position?: string | null;
    is_goalkeeper?: boolean;
    /** YYYY-MM-DD */
    registered_on?: string | null;
    /** YYYY-MM */
    fee_start?: string | null;
    parent_name?: string;
    parent_phone?: string;
}

interface Option {
    id?: number;
    name: string;
}

interface StudentFormProps {
    open: boolean;
    onClose: () => void;
    onSubmit: (e: React.FormEvent) => void;
    isSaving?: boolean;

    student: StudentFormClass;
    setStudent: React.Dispatch<React.SetStateAction<StudentFormClass>>;

    classes: Option[];
    genders: Option[];
    bloodTypes: Option[];
    positions: Option[];
}

export default function StudentForm({
    open,
    onClose,
    onSubmit,
    isSaving,
    student,
    setStudent,
    classes,
    genders,
    bloodTypes,
    positions,
}: StudentFormProps) {
    const handleChange = (key: keyof StudentFormClass, value: any) => {
        setStudent(prev => ({
            ...prev,
            [key]: value,
        }));
    };

    return (
        <BaseModal
            open={open}
            onClose={onClose}
            title={student?.id ? "Edit Data Siswa" : "Tambah Siswa Baru"}
            subtitle="Akademi FKC"
        >
            <form
                onSubmit={(e) => {
                    onSubmit(e);
                }}
                className="p-6 space-y-5 max-h-[80vh] overflow-y-auto"
            >
                <StudentPhotoPicker
                    name={student.name || ""}
                    currentUrl={student.photo_url}
                    change={student.photo_change ?? null}
                    onChange={(c) => handleChange("photo_change", c)}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                        <FormInput
                            label="Username"
                            placeholder={student.id ? "" : "Kosongkan = dibuat otomatis"}
                            autoComplete="off"
                            maxLength={64}
                            value={student.username || ""}
                            onChange={(v) => handleChange("username", v.target.value.toLowerCase().replace(/\s/g, ""))}
                        />
                        <p className="px-2 text-xs text-slate-500">Huruf kecil, angka, titik, atau garis bawah. Dipakai siswa untuk masuk.</p>
                    </div>

                    <FormInput
                        label="Password"
                        placeholder="Kosongkan = afkc2026"
                        value={student.password || ""}
                        onChange={(v) => handleChange("password", v.target.value)}
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormInput
                        label="Nama"
                        required
                        value={student.name || ""}
                        onChange={(v) => handleChange("name", v.target.value)}
                    />

                    <FormInput
                        label="Panggilan"
                        required
                        value={student.nickname || ""}
                        onChange={(v) => handleChange("nickname", v.target.value)}
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormInput
                        label="Tempat Lahir"
                        value={student.birth_place || ""}
                        onChange={(v) => handleChange("birth_place", v.target.value)}
                    />

                    <FormDate
                        label="Tanggal Lahir"
                        value={student.birth_date?.slice(0, 10) || ""}
                        onChange={(v) => handleChange("birth_date", v)}
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormSelect
                        label="Jenis Kelamin"
                        value={student.gender ?? ""}
                        options={genders}
                        onChange={(v) => handleChange("gender", v.target.value)}
                    />

                    <FormSelect
                        label="Golongan Darah"
                        value={student.blood_type ?? ""}
                        options={bloodTypes}
                        onChange={(v) => handleChange("blood_type", v.target.value)}
                    />
                </div>

                <FormInput
                    label="Asal Sekolah"
                    placeholder="Mis. SDN 1 Cirebon"
                    maxLength={255}
                    value={student.school || ""}
                    onChange={(v) => handleChange("school", v.target.value)}
                />

                <FormTextarea
                    label="Alamat"
                    value={student.address || ""}
                    onChange={(v) => handleChange("address", v.target.value)}
                />

                <FormTextarea
                    label="Riwayat Penyakit"
                    value={student.disease_history || ""}
                    onChange={(v) => handleChange("disease_history", v.target.value)}
                />

                <div className="pt-4 border-t">
                    <h4 className="text-xs font-black uppercase mb-3">
                        Informasi Akademik
                    </h4>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                        <FormSelect
                            label="Kelas"
                            required
                            value={student.class_id ?? ""}
                            options={classes}
                            onChange={(v) => handleChange("class_id", Number(v.target.value))}
                        />

                        <div className="relative">
                            <FormSelect
                                label="Posisi"
                                emptyLabel="Belum ditentukan"
                                value={student.position ?? ""}
                                options={positions}
                                onChange={(v) => handleChange("position", v.target.value || null)}
                            />

                            {student.position && student.position != 'KIPER' && (
                                <FormCheckbox
                                    label="Posisi Kiper Juga"
                                    helperText="Centang jika pemain juga mengikuti latihan kiper"
                                    checked={student.is_goalkeeper ?? false}
                                    onChange={(e) =>
                                        handleChange("is_goalkeeper", e.target.checked)
                                    }
                                />
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormDate
                            label="Waktu Registrasi"
                            value={student.registered_on?.slice(0, 10) || ""}
                            onChange={(v) => handleChange("registered_on", v)}
                            hint="Kosongkan = hari ini."
                        />
                        <FormDate
                            label="Mulai Iuran"
                            mode="month"
                            value={student.fee_start || ""}
                            onChange={(v) => handleChange("fee_start", v)}
                            hint="Bulan pertama wajib iuran (MM/YYYY). Bulan sebelumnya tidak dihitung tunggakan."
                        />
                    </div>
                </div>

                <div className="pt-4 border-t">
                    <h4 className="text-xs font-black uppercase mb-3">
                        Informasi Wali
                    </h4>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormInput
                            label="Nama Orang Tua"
                            value={student.parent_name || ""}
                            onChange={(v) => handleChange("parent_name", v.target.value)}
                        />

                        <FormInput
                            label="Telepon Orang Tua"
                            value={student.parent_phone || ""}
                            onChange={(v) => handleChange("parent_phone", v.target.value)}
                        />
                    </div>
                </div>

                <div className="flex gap-3 pt-6 sticky bottom-0 bg-white">
                    <BaseButton
                        type="button"
                        variant="secondary"
                        className="flex-1"
                        onClick={onClose}
                    >
                        Batal
                    </BaseButton>

                    <BaseButton
                        type="submit"
                        className="flex-[2]"
                        disabled={isSaving}
                    >
                        {isSaving ? "Menyimpan..." : "Simpan Data"}
                    </BaseButton>
                </div>
            </form>
        </BaseModal>
    );
}
