import { z } from "zod";

// User Schema
export interface User {
  id: string;
  username: string;
  role: "admin" | "marketing";
  createdAt: string;
}

export const insertUserSchema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters").max(50),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["admin", "marketing"]).default("marketing"),
});
export type InsertUser = z.infer<typeof insertUserSchema>;

export const updateUserSchema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters").max(50).optional(),
  password: z.string().min(6, "Password must be at least 6 characters").optional(),
  role: z.enum(["admin", "marketing"]).optional(),
});
export type UpdateUser = z.infer<typeof updateUserSchema>;

export const registerSchema = insertUserSchema;
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;

// Patient Schema
export interface Patient {
  id: string;
  name: string;
  phone: string;
  registrationDate: string;
}

export const insertPatientSchema = z.object({
  name: z.string().min(1, "Patient name is required"),
  phone: z.string().min(10, "Phone number must be at least 10 digits"),
  registrationDate: z.string(),
});

export type InsertPatient = z.infer<typeof insertPatientSchema>;

// Patient Photo Schema
export interface PatientPhoto {
  id: string;
  patientId: string;
  capturedAt: string;
  uploadedAt: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

export interface StoredPatientPhoto extends Omit<PatientPhoto, "url"> {
  storageKey: string;
  fileName: string;
}

export const patientPhotoUploadSchema = z.object({
  capturedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Photo date must use YYYY-MM-DD format")
    .refine((value) => {
      const [year, month, day] = value.split("-").map(Number);
      const date = new Date(Date.UTC(year, month - 1, day));
      return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
      );
    }, "Photo date is invalid"),
});

export type PatientPhotoUpload = z.infer<typeof patientPhotoUploadSchema>;

// Visit Schema
export interface Visit {
  id: string;
  patientId: string;
  date: string;
  complaints: string;
  diagnosis: string;
  visitNumber: number;
}

export const insertVisitSchema = z.object({
  patientId: z.string().min(1, "Patient ID is required"),
  date: z.string(),
  complaints: z.string().min(1, "Complaints are required"),
  diagnosis: z.string().min(1, "Diagnosis is required"),
});

export type InsertVisit = z.infer<typeof insertVisitSchema>;

// Medicine Schema
export interface Medicine {
  id: string;
  name: string;
  purchaseCost: number;
  sellingPrice: number;
  quantity: number;
}

export const insertMedicineSchema = z.object({
  name: z.string().min(1, "Medicine name is required"),
  purchaseCost: z.number().min(0, "Purchase cost must be positive"),
  sellingPrice: z.number().min(0, "Selling price must be positive"),
  quantity: z.number().min(0, "Quantity must be positive"),
});

export type InsertMedicine = z.infer<typeof insertMedicineSchema>;

// Treatment Schema
export interface Treatment {
  id: string;
  name: string;
  defaultPrice: number;
}

export const insertTreatmentSchema = z.object({
  name: z.string().min(1, "Treatment name is required"),
  defaultPrice: z.number().min(0, "Price must be positive"),
});

export type InsertTreatment = z.infer<typeof insertTreatmentSchema>;

// Bill Item for medicines in a bill
export interface BillMedicineItem {
  medicineId: string;
  medicineName: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number; // User input percentage
  discount?: number; // Calculated amount
  total: number;
}

// Bill Item for treatments in a bill
export interface BillTreatmentItem {
  treatmentId: string;
  treatmentName: string;
  price: number;
}

// Bill Schema
export interface Bill {
  id: string;
  patientId: string;
  patientName: string;
  date: string;
  treatments: BillTreatmentItem[];
  medicines: BillMedicineItem[];
  treatmentTotal: number;
  medicineTotal: number;
  grandTotal: number;
  discount: number;
  finalAmount: number;
  amountPaid: number;
  pendingAmount: number;
}

// Archived snapshot of a bill that was deleted (audit trail)
export interface DeletedBill extends Bill {
  paymentStatus: "Paid" | "Partial" | "Pending";
  deletedAt: string;
  deletedBy: string;
  deleteReason: string; // "Bill deleted" | "Patient deleted"
  payments: Array<{ amount: number; date: string; paymentMode: string }>;
}

// What the audit list API returns: the line-item JSON (treatments, medicines, payments) stays in
// the deleted_bills table but is not sent, since the audit table only shows the summary columns.
export type DeletedBillSummary = Omit<DeletedBill, "treatments" | "medicines" | "payments">;

export const insertBillSchema = z.object({
  patientId: z.string().min(1, "Patient is required"),
  date: z.string(),
  treatments: z.array(z.object({
    treatmentId: z.string(),
    treatmentName: z.string(),
    price: z.number(),
  })),
  medicines: z.array(z.object({
    medicineId: z.string(),
    medicineName: z.string(),
    quantity: z.number().min(1),
    unitPrice: z.number().min(0),
    discountPercent: z.number().min(0).max(100).optional().default(0),
    discount: z.number().min(0).optional().default(0),
    total: z.number(),
  })),
  treatmentTotal: z.number(),
  medicineTotal: z.number(),
  grandTotal: z.number(),
  discount: z.number().default(0),
  finalAmount: z.number(),
  amountPaid: z.number().min(0),
  paymentMode: z.enum(["Cash", "Online"]).default("Cash"),
});

export type InsertBill = z.infer<typeof insertBillSchema>;

// Expense Schema
export interface Expense {
  id: string;
  description: string;
  amount: number;
  date: string;
  category: string;
}

export const insertExpenseSchema = z.object({
  description: z.string().min(1, "Description is required"),
  amount: z.number().min(0, "Amount must be positive"),
  date: z.string(),
  category: z.string().min(1, "Category is required"),
});

export type InsertExpense = z.infer<typeof insertExpenseSchema>;

// Payment adjustment schema
export const paymentAdjustmentSchema = z.object({
  billId: z.string(),
  amountPaid: z.number().min(0),
});

export type PaymentAdjustment = z.infer<typeof paymentAdjustmentSchema>;

// Report types
export interface MonthlyReport {
  month: string;
  year: number;
  totalRevenue: number;
  totalExpenses: number;
  profit: number;
  treatmentRevenue: number;
  medicineRevenue: number;
  medicineProfit: number;
}

export interface MedicineReport {
  medicineId: string;
  medicineName: string;
  quantitySold: number;
  totalRevenue: number;
  totalCost: number;
  profit: number;
}

// Pagination Schema
export const paginationSchema = z.object({
  // No default: pages fetch whole lists and filter client-side, so a default cap
  // silently hid the oldest records once a table grew past it.
  limit: z.coerce.number().int().positive().max(1000).optional(),
  offset: z.coerce.number().int().nonnegative().default(0),
});

export type PaginationParams = z.infer<typeof paginationSchema>;

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
}

// Appointment Schema
export interface Appointment {
  id: string;
  patientId: string;
  patientName?: string; // Optional, for display purposes
  date: string;
  time: string; // Time string like "14:30"
  reason: string;
  status: string; // "Scheduled", "Completed", "Cancelled"
  isUpcoming: boolean; // Computed or stored
}

export const insertAppointmentSchema = z.object({
  patientId: z.string().min(1, "Patient ID is required"),
  date: z.string(),
  time: z.string().default("09:00"),
  reason: z.string().optional().default(""),
  status: z.enum(["Scheduled", "Completed", "Cancelled"]).default("Scheduled"),
});

export type InsertAppointment = z.infer<typeof insertAppointmentSchema>;

// Payment Ledger Schema
export interface PaymentLedger {
  id: string;
  billId: string;
  patientId: string;
  amount: number;
  date: string;
  paymentMode: "Cash" | "Online";
}

export const insertPaymentLedgerSchema = z.object({
  billId: z.string().min(1, "Bill ID is required"),
  patientId: z.string().min(1, "Patient ID is required"),
  amount: z.number().min(0, "Amount must be positive"),
  date: z.string(),
  paymentMode: z.enum(["Cash", "Online"]).default("Cash"),
});

export type InsertPaymentLedger = z.infer<typeof insertPaymentLedgerSchema>;

// Lead Schema
export interface LeadFollowUp {
  date: string;
  note: string;
}

export const leadFollowUpSchema = z.object({
  date: z.string().optional().default(""),
  note: z.string().optional().default(""),
});

export interface Lead {
  id: string;
  name: string;
  phone: string | null;
  status: "hot" | "warm" | "cold" | "lost" | "converted";
  source: string;
  notes: string | null;
  inquiryReason: string;
  inquiryDate: string;
  followUp1: string;
  followUp2: string;
  followUps: LeadFollowUp[];
  createdAt: string;
  convertedPatientId: string | null;
}

export const insertLeadSchema = z.object({
  name: z.string().min(1, "Patient name is required"),
  phone: z.string().optional().nullable().or(z.literal(""))
    .refine((val) => !val || /^\d{10}$/.test(val), {
      message: "Phone number must be exactly 10 digits",
    }),
  status: z.enum(["hot", "warm", "cold", "lost", "converted"]).default("warm"),
  source: z.string().min(1, "Lead source is required").default("other"),
  notes: z.string().optional().nullable().default(""),
  inquiryReason: z.string().optional().nullable().default(""),
  inquiryDate: z.string().optional().nullable().default(""),
  followUp1: z.string().optional().nullable().default(""),
  followUp2: z.string().optional().nullable().default(""),
  followUps: z.array(leadFollowUpSchema).optional().default([]),
  convertedPatientId: z.string().optional().nullable().default(null),
});

export const updateLeadSchema = z.object({
  name: z.string().min(1, "Patient name is required").optional(),
  phone: z.string().optional().nullable().or(z.literal(""))
    .refine((val) => val === undefined || !val || /^\d{10}$/.test(val), {
      message: "Phone number must be exactly 10 digits",
    }),
  status: z.enum(["hot", "warm", "cold", "lost", "converted"]).optional(),
  source: z.string().min(1, "Lead source is required").optional(),
  notes: z.string().optional().nullable(),
  inquiryReason: z.string().optional().nullable(),
  inquiryDate: z.string().optional().nullable(),
  followUp1: z.string().optional().nullable(),
  followUp2: z.string().optional().nullable(),
  followUps: z.array(leadFollowUpSchema).optional(),
  convertedPatientId: z.string().optional().nullable(),
});

export type InsertLead = z.infer<typeof insertLeadSchema>;
export type UpdateLead = z.infer<typeof updateLeadSchema>;
