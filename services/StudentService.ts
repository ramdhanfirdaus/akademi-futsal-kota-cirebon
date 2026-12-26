import api from "@/services/api";
import { Student, StudentFilters, ApiResponse } from "@/types.ts";

export type ImportResult = {
    dry_run: boolean;
    count: number;
    created: { row: number; name: string; username: string; class: string }[];
};

class StudentService {
    async getStudents(filters: StudentFilters): Promise<ApiResponse<Student[]>> {
        return await api.get("/students", {
            params: filters,
        });
    }

    async createStudent(payload: Partial<Student>): Promise<Student> {
        const response = await api.post("/students", payload);
        return (response as unknown as ApiResponse<Student>).data;
    }

    async updateStudent(id: string, payload: Partial<Student>): Promise<Student> {
        const response = await api.put(`/students/${id}`, payload);
        return (response as unknown as ApiResponse<Student>).data;
    }

    /** All-or-nothing import; `dryRun` only validates. Validation problems come back as a 422 with `errors`. */
    async importStudents(rows: Record<string, unknown>[], dryRun: boolean): Promise<ImportResult> {
        const response = await api.post("/students/import", { rows, dry_run: dryRun });
        return (response as unknown as ApiResponse<ImportResult>).data;
    }

    /** "Ubah Waktu Registrasi" for many students at once; `registered_on` is YYYY-MM-DD. */
    async setRegistrationDate(studentIds: number[], registeredOn: string): Promise<{ updated: number }> {
        const response = await api.put("/students/registration-date", { student_ids: studentIds, registered_on: registeredOn });
        return response.data;
    }

    async getStudent(id: number): Promise<Student> {
        const response = await api.get(`/students/${id}`);
        return response.data;
    }

    /** `photo` and `thumb` are data URLs already shrunk in the browser (see studentPhotoPair). */
    async setPhoto(id: number, pair: { photo: string; thumb: string }): Promise<Student> {
        const response = await api.put(`/students/${id}/photo`, pair);
        return response.data;
    }

    async removePhoto(id: number): Promise<Student> {
        const response = await api.delete(`/students/${id}/photo`);
        return response.data;
    }

    async deleteStudent(id: string): Promise<void> {
        await api.delete(`/students/${id}`);
    }
}

export default new StudentService();
