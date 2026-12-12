import {
  type Patient,
  type InsertPatient,
  type StoredPatientPhoto,
  type Visit,
  type InsertVisit,
  type Medicine,
  type InsertMedicine,
  type Treatment,
  type InsertTreatment,
  type Bill,
  type DeletedBill,
  type DeletedBillSummary,
  type InsertBill,
  type Expense,
  type InsertExpense,
  type BillTreatmentItem,
  type BillMedicineItem,
  type Appointment,
  type InsertAppointment,
  type PaymentLedger,
  type InsertPaymentLedger,
  type Lead,
  type LeadFollowUp,
  type InsertLead,
  type UpdateLead,
  type User,
  type InsertUser,
  type UpdateUser,
} from "@shared/schema";
import { randomUUID } from "crypto";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required");
}

const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: false,
  },
});

export interface IStorage {
  // Patients
  getPatients(): Promise<Patient[]>;
  getPatient(id: string): Promise<Patient | undefined>;
  createPatient(patient: InsertPatient): Promise<Patient>;
  updatePatient(id: string, patient: InsertPatient): Promise<Patient | undefined>;
  deletePatient(id: string, deletedBy?: string): Promise<boolean>;

  // Patient photos
  getPatientPhotos(patientId: string): Promise<StoredPatientPhoto[]>;
  getPatientPhoto(id: string): Promise<StoredPatientPhoto | undefined>;
  createPatientPhoto(photo: Omit<StoredPatientPhoto, "id" | "uploadedAt">): Promise<StoredPatientPhoto>;
  deletePatientPhoto(id: string): Promise<StoredPatientPhoto | undefined>;

  // Visits
  getVisits(): Promise<Visit[]>;
  getVisitsByPatient(patientId: string): Promise<Visit[]>;
  createVisit(visit: InsertVisit): Promise<Visit>;
  updateVisit(id: string, visit: InsertVisit): Promise<Visit | undefined>;

  // Medicines
  getMedicines(): Promise<Medicine[]>;
  getMedicine(id: string): Promise<Medicine | undefined>;
  createMedicine(medicine: InsertMedicine): Promise<Medicine>;
  updateMedicine(id: string, medicine: InsertMedicine): Promise<Medicine | undefined>;
  deleteMedicine(id: string): Promise<boolean>;
  updateMedicineStock(id: string, quantity: number): Promise<Medicine | undefined>;

  // Treatments
  getTreatments(): Promise<Treatment[]>;
  getTreatment(id: string): Promise<Treatment | undefined>;
  createTreatment(treatment: InsertTreatment): Promise<Treatment>;
  updateTreatment(id: string, treatment: InsertTreatment): Promise<Treatment | undefined>;
  deleteTreatment(id: string): Promise<boolean>;

  // Bills
  getBills(): Promise<Bill[]>;
  getBill(id: string): Promise<Bill | undefined>;
  createBill(bill: InsertBill, patientName: string): Promise<Bill>;
  createBillWithStockUpdate(bill: InsertBill, patientName: string): Promise<Bill>;
  updateBill(id: string, bill: InsertBill, patientName: string): Promise<Bill | undefined>;
  updateBillPayment(id: string, amountPaid: number): Promise<Bill | undefined>;
  updatePatientBillsName(patientId: string, patientName: string): Promise<void>;
  deleteBill(id: string, deletedBy?: string): Promise<boolean>;
  getDeletedBills(): Promise<DeletedBillSummary[]>;

  // Expenses
  getExpenses(): Promise<Expense[]>;
  getExpense(id: string): Promise<Expense | undefined>;
  createExpense(expense: InsertExpense): Promise<Expense>;
  updateExpense(id: string, expense: InsertExpense): Promise<Expense | undefined>;
  deleteExpense(id: string): Promise<boolean>;

  // Appointments
  getAppointments(): Promise<Appointment[]>;
  getAppointment(id: string): Promise<Appointment | undefined>;
  getAppointmentsByPatient(patientId: string): Promise<Appointment[]>;
  createAppointment(appointment: InsertAppointment): Promise<Appointment>;
  updateAppointment(id: string, appointment: InsertAppointment): Promise<Appointment | undefined>;
  deleteAppointment(id: string): Promise<boolean>;

  // Payment Ledger
  getPaymentLedgers(): Promise<PaymentLedger[]>;
  createPaymentLedgerEntry(payment: InsertPaymentLedger): Promise<PaymentLedger>;
  getPatientsPaginated(limit: number | null, offset: number): Promise<{ data: Patient[]; total: number }>;

  // Leads
  getLeads(): Promise<Lead[]>;
  getLeadsPaginated(limit: number | null, offset: number): Promise<{ data: Lead[]; total: number }>;
  getLead(id: string): Promise<Lead | undefined>;
  createLead(lead: InsertLead): Promise<Lead>;
  updateLead(id: string, lead: UpdateLead): Promise<Lead | undefined>;
  deleteLead(id: string): Promise<boolean>;

  // Users/Auth
  getUsers(): Promise<User[]>;
  getUserById(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser & { passwordHash?: string }): Promise<User>;
  updateUser(id: string, user: UpdateUser & { passwordHash?: string }): Promise<User | undefined>;
  deleteUser(id: string): Promise<boolean>;
}

type DbUserRow = {
  id: string | number;
  username: string;
  password_hash: string;
  role: string;
  created_at: string;
};

type DbPatientRow = {
  id: string | number;
  name: string;
  phone: string;
  registration_date: string;
};

type DbPatientPhotoRow = {
  id: string;
  patient_id: string;
  storage_key: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  captured_at: string;
  uploaded_at: string;
};

type DbVisitRow = {
  id: string | number;
  patient_id: string | number;
  date: string;
  complaints: string;
  diagnosis: string;
  visit_number: number;
};

type DbMedicineRow = {
  id: string | number;
  name: string;
  purchase_cost: number;
  selling_price: number;
  quantity: number;
};

type DbTreatmentRow = {
  id: string | number;
  name: string;
  default_price: number;
};

type DbBillRow = {
  id: string | number;
  patient_id: string | number;
  patient_name: string;
  date: string;
  treatments: BillTreatmentItem[] | string;
  medicines: BillMedicineItem[] | string;
  treatment_total: number;
  medicine_total: number;
  grand_total: number;
  discount: number;
  final_amount: number;
  amount_paid: number;
  pending_amount: number;
};

type DbExpenseRow = {
  id: string | number;
  description: string;
  amount: number;
  date: string;
  category: string;
};

type DbAppointmentRow = {
  id: string | number;
  patient_id: string | number;
  patient_name?: string; // We might join this or fetch it separately
  date: string;
  time: string;
  reason: string;
  status: string;
};

type DbPaymentLedgerRow = {
  id: string | number;
  bill_id: string | number;
  patient_id: string | number;
  amount: number;
  date: string;
  payment_mode: string;
};

type DbLeadRow = {
  id: string | number;
  name: string;
  phone: string | null;
  status: string;
  source: string;
  notes: string | null;
  inquiry_reason: string | null;
  inquiry_date: string | null;
  follow_up_1: string | null;
  follow_up_2: string | null;
  follow_ups: LeadFollowUp[] | string | null;
  created_at: string;
  converted_patient_id: string | number | null;
};

const createTableStatements = [
  `CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'marketing',
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS leads (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    status TEXT NOT NULL DEFAULT 'warm',
    source TEXT NOT NULL DEFAULT 'other',
    notes TEXT NOT NULL DEFAULT '',
    inquiry_reason TEXT NOT NULL DEFAULT '',
    inquiry_date TEXT NOT NULL DEFAULT '',
    follow_up_1 TEXT NOT NULL DEFAULT '',
    follow_up_2 TEXT NOT NULL DEFAULT '',
    follow_ups JSONB NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    converted_patient_id TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS leads_converted_patient_idx ON leads(converted_patient_id)`,
  `CREATE TABLE IF NOT EXISTS patients (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    registration_date TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS patient_photos (
    id UUID PRIMARY KEY,
    patient_id TEXT NOT NULL,
    storage_key TEXT UNIQUE NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    captured_at TEXT NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS patient_photos_patient_idx ON patient_photos(patient_id)`,
  `CREATE TABLE IF NOT EXISTS visits (
    id UUID PRIMARY KEY,
    patient_id UUID REFERENCES patients(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    complaints TEXT NOT NULL,
    diagnosis TEXT NOT NULL,
    visit_number INTEGER NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS visits_patient_idx ON visits(patient_id)`,
  `CREATE TABLE IF NOT EXISTS medicines (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    purchase_cost DOUBLE PRECISION NOT NULL,
    selling_price DOUBLE PRECISION NOT NULL,
    quantity INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS treatments (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    default_price DOUBLE PRECISION NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bills (
    id UUID PRIMARY KEY,
    patient_id UUID REFERENCES patients(id) ON DELETE CASCADE,
    patient_name TEXT NOT NULL,
    date TEXT NOT NULL,
    treatments JSONB NOT NULL,
    medicines JSONB NOT NULL,
    treatment_total DOUBLE PRECISION NOT NULL,
    medicine_total DOUBLE PRECISION NOT NULL,
    grand_total DOUBLE PRECISION NOT NULL,
    discount DOUBLE PRECISION DEFAULT 0,
    final_amount DOUBLE PRECISION DEFAULT 0,
    amount_paid DOUBLE PRECISION NOT NULL,
    pending_amount DOUBLE PRECISION NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS bills_patient_idx ON bills(patient_id)`,
  `CREATE TABLE IF NOT EXISTS expenses (
    id UUID PRIMARY KEY,
    description TEXT NOT NULL,
    amount DOUBLE PRECISION NOT NULL,
    date TEXT NOT NULL,
    category TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS appointments (
    id UUID PRIMARY KEY,
    patient_id UUID REFERENCES patients(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS appointments_patient_idx ON appointments(patient_id)`,
  `CREATE TABLE IF NOT EXISTS payment_ledger (
    id UUID PRIMARY KEY,
    bill_id UUID REFERENCES bills(id) ON DELETE CASCADE,
    patient_id UUID REFERENCES patients(id) ON DELETE CASCADE,
    amount DOUBLE PRECISION NOT NULL,
    date TEXT NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'Cash'
  )`,
  `CREATE INDEX IF NOT EXISTS payment_ledger_date_idx ON payment_ledger(date)`,
  // Audit trail: a full snapshot of every bill at the moment it is deleted.
  `CREATE TABLE IF NOT EXISTS deleted_bills (
    bill_id TEXT NOT NULL,
    patient_id TEXT,
    patient_name TEXT NOT NULL,
    date TEXT NOT NULL,
    treatments JSONB NOT NULL,
    medicines JSONB NOT NULL,
    treatment_total DOUBLE PRECISION NOT NULL,
    medicine_total DOUBLE PRECISION NOT NULL,
    grand_total DOUBLE PRECISION NOT NULL,
    discount DOUBLE PRECISION DEFAULT 0,
    final_amount DOUBLE PRECISION DEFAULT 0,
    amount_paid DOUBLE PRECISION NOT NULL,
    pending_amount DOUBLE PRECISION NOT NULL,
    payments JSONB NOT NULL DEFAULT '[]',
    delete_reason TEXT NOT NULL DEFAULT 'Bill deleted',
    deleted_by TEXT NOT NULL DEFAULT 'unknown',
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS deleted_bills_deleted_at_idx ON deleted_bills(deleted_at)`,
];

async function ensureTables(): Promise<void> {
  for (const statement of createTableStatements) {
    await pool.query(statement);
  }
  // Migration for new time column
  await pool.query("ALTER TABLE appointments ADD COLUMN IF NOT EXISTS time TEXT DEFAULT ''");

  // Migration for missing columns in users table
  try {
    await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'marketing'");
    await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()");
  } catch (e) {
    console.error("Migration error adding columns to users:", e);
  }

  // Migration for users table password to password_hash
  try {
    const { rows } = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name='users' AND column_name='password'");
    if (rows.length > 0) {
      await pool.query("ALTER TABLE users RENAME COLUMN password TO password_hash");
    }
  } catch (e) {
    console.error("Migration error for users table:", e);
  }

  // Auto-sync sequence for users if it exists (fixes live db insert errors)
  try {
    await pool.query(`
      SELECT setval(
        pg_get_serial_sequence('users', 'id'), 
        COALESCE((SELECT MAX(id)+1 FROM users), 1), 
        false
      );
    `);
  } catch (e) {
    // Ignore error if users table does not have a serial sequence
  }

  // Migration for discount fields
  await pool.query("ALTER TABLE bills ADD COLUMN IF NOT EXISTS discount DOUBLE PRECISION DEFAULT 0");
  await pool.query("ALTER TABLE bills ADD COLUMN IF NOT EXISTS final_amount DOUBLE PRECISION DEFAULT 0");

  // Backfill final_amount for existing records if it's 0 but grand_total is not (optional but good for consistency)
  // We can assume if final_amount is 0 and discount is 0, final_amount should match grand_total.
  await pool.query("UPDATE bills SET final_amount = grand_total WHERE final_amount = 0 AND discount = 0 AND grand_total > 0");

  // Migration for soft delete: deleted bills keep their row, hidden by deleted_at
  await pool.query("ALTER TABLE bills ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ");

  // Migration for payment_mode
  await pool.query("ALTER TABLE payment_ledger ADD COLUMN IF NOT EXISTS payment_mode TEXT NOT NULL DEFAULT 'Cash'");

  // Migration for inline CRM lead columns
  await pool.query("ALTER TABLE leads ADD COLUMN IF NOT EXISTS inquiry_reason TEXT NOT NULL DEFAULT ''");
  await pool.query("ALTER TABLE leads ADD COLUMN IF NOT EXISTS inquiry_date TEXT NOT NULL DEFAULT ''");
  await pool.query("ALTER TABLE leads ADD COLUMN IF NOT EXISTS follow_up_1 TEXT NOT NULL DEFAULT ''");
  await pool.query("ALTER TABLE leads ADD COLUMN IF NOT EXISTS follow_up_2 TEXT NOT NULL DEFAULT ''");
  await pool.query("ALTER TABLE leads ADD COLUMN IF NOT EXISTS follow_ups JSONB NOT NULL DEFAULT '[]'");

  // Backfill payment_ledger
  const { rowCount } = await pool.query("SELECT 1 FROM payment_ledger LIMIT 1");
  if (!rowCount) {
    try {
      await pool.query(`
        INSERT INTO payment_ledger (id, bill_id, patient_id, amount, date, payment_mode)
        SELECT gen_random_uuid(), id, patient_id, amount_paid, date, 'Cash'
        FROM bills
        WHERE amount_paid > 0
      `);
    } catch (e) {
      console.error("Error backfilling payment_ledger:", e);
    }
  }
}

class DataCache {
  private store = new Map<string, { value: unknown; expires: number }>();
  constructor(private ttlMs: number) { }

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expires) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T): void {
    this.store.set(key, { value, expires: Date.now() + this.ttlMs });
  }

  invalidate(prefix?: string): void {
    if (!prefix) {
      this.store.clear();
      return;
    }
    for (const key of Array.from(this.store.keys())) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }
}

type EntityTable = "patients" | "visits" | "medicines" | "treatments" | "bills" | "expenses" | "appointments" | "payment_ledger" | "leads" | "users";
type IdMode = "numeric" | "text";

async function getColumnDataType(table: string, column: string): Promise<string | undefined> {
  const { rows } = await pool.query<{ data_type: string }>(
    `SELECT data_type
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [table, column],
  );
  return rows[0]?.data_type;
}

async function detectIdModes(): Promise<Record<EntityTable, IdMode>> {
  const tables: EntityTable[] = ["patients", "visits", "medicines", "treatments", "bills", "expenses", "appointments", "payment_ledger", "leads", "users"];
  const entries = await Promise.all(
    tables.map(async (table) => {
      const dataType = await getColumnDataType(table, "id");
      const mode: IdMode = dataType === "bigint" || dataType === "integer" ? "numeric" : "text";
      return [table, mode] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<EntityTable, IdMode>;
}

const normalizeId = (value: string | number): string => value.toString();

const mapUser = (row: DbUserRow): User => ({
  id: normalizeId(row.id),
  username: row.username,
  role: (row.role || "marketing") as "admin" | "marketing",
  createdAt: row.created_at,
});

const mapPatient = (row: DbPatientRow): Patient => ({
  id: normalizeId(row.id),
  name: row.name,
  phone: row.phone,
  registrationDate: row.registration_date,
});

const mapPatientPhoto = (row: DbPatientPhotoRow): StoredPatientPhoto => ({
  id: row.id,
  patientId: row.patient_id,
  storageKey: row.storage_key,
  fileName: row.file_name,
  mimeType: row.mime_type,
  sizeBytes: row.size_bytes,
  capturedAt: row.captured_at,
  uploadedAt: row.uploaded_at,
});

const mapVisit = (row: DbVisitRow): Visit => ({
  id: normalizeId(row.id),
  patientId: normalizeId(row.patient_id),
  date: row.date,
  complaints: row.complaints,
  diagnosis: row.diagnosis,
  visitNumber: row.visit_number,
});

const mapMedicine = (row: DbMedicineRow): Medicine => ({
  id: normalizeId(row.id),
  name: row.name,
  purchaseCost: row.purchase_cost,
  sellingPrice: row.selling_price,
  quantity: row.quantity,
});

const mapTreatment = (row: DbTreatmentRow): Treatment => ({
  id: normalizeId(row.id),
  name: row.name,
  defaultPrice: row.default_price,
});

const mapBill = (row: DbBillRow): Bill => {
  // Parse medicines if it's a string (stored as JSON in DB)
  let medicines = row.medicines ?? [];
  if (typeof medicines === "string") {
    try {
      medicines = JSON.parse(medicines);
    } catch (e) {
      medicines = [];
    }
  }

  // Parse treatments if it's a string (stored as JSON in DB)
  let treatments = row.treatments ?? [];
  if (typeof treatments === "string") {
    try {
      treatments = JSON.parse(treatments);
    } catch (e) {
      treatments = [];
    }
  }

  // Properly handle finalAmount - only fallback to grand_total if finalAmount is truly null/undefined
  const finalAmount = row.final_amount !== null && row.final_amount !== undefined
    ? row.final_amount
    : row.grand_total;

  return {
    id: normalizeId(row.id),
    patientId: normalizeId(row.patient_id),
    patientName: row.patient_name,
    date: row.date,
    treatments: treatments as BillTreatmentItem[],
    medicines: medicines as BillMedicineItem[],
    treatmentTotal: row.treatment_total,
    medicineTotal: row.medicine_total,
    grandTotal: row.grand_total,
    discount: row.discount || 0,
    finalAmount: finalAmount,
    amountPaid: row.amount_paid,
    pendingAmount: row.pending_amount,
  };
};

const mapExpense = (row: DbExpenseRow): Expense => ({
  id: normalizeId(row.id),
  description: row.description,
  amount: row.amount,
  date: row.date,
  category: row.category,
});

const mapAppointment = (row: DbAppointmentRow): Appointment => ({
  id: normalizeId(row.id),
  patientId: normalizeId(row.patient_id),
  patientName: row.patient_name,
  date: row.date,
  time: row.time || "09:00", // Default for legacy data
  reason: row.reason,
  status: row.status,
  isUpcoming: new Date(row.date) >= new Date(new Date().setHours(0, 0, 0, 0)),
});

const mapPaymentLedger = (row: DbPaymentLedgerRow): PaymentLedger => ({
  id: normalizeId(row.id),
  billId: normalizeId(row.bill_id),
  patientId: normalizeId(row.patient_id),
  amount: row.amount,
  date: row.date,
  paymentMode: (row.payment_mode || "Cash") as "Cash" | "Online",
});

const parseLeadFollowUps = (raw: LeadFollowUp[] | string | null | undefined): LeadFollowUp[] => {
  let list: unknown = raw ?? [];
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) {
    return [];
  }
  return list.map((item: any) => ({
    date: typeof item?.date === "string" ? item.date : "",
    note: typeof item?.note === "string" ? item.note : "",
  }));
};

const mapLead = (row: DbLeadRow): Lead => {
  let followUps = parseLeadFollowUps(row.follow_ups);
  if (followUps.length === 0 && (row.follow_up_1 || row.follow_up_2)) {
    followUps = [
      { date: "", note: row.follow_up_1 || "" },
      ...(row.follow_up_2 ? [{ date: "", note: row.follow_up_2 }] : []),
    ];
  }
  return {
    id: normalizeId(row.id),
    name: row.name,
    phone: row.phone,
    status: row.status as "hot" | "warm" | "cold" | "lost" | "converted",
    source: row.source,
    notes: row.notes,
    inquiryReason: row.inquiry_reason || "",
    inquiryDate: row.inquiry_date || (row.created_at ? row.created_at.slice(0, 10) : ""),
    followUp1: followUps[0]?.note ?? row.follow_up_1 ?? "",
    followUp2: followUps[1]?.note ?? row.follow_up_2 ?? "",
    followUps,
    createdAt: row.created_at,
    convertedPatientId: row.converted_patient_id ? normalizeId(row.converted_patient_id) : null,
  };
};

export class PostgresStorage implements IStorage {
  private ready: Promise<void>;
  private idModes: Record<EntityTable, IdMode> = {
    patients: "text",
    visits: "text",
    medicines: "text",
    treatments: "text",
    bills: "text",
    expenses: "text",
    appointments: "text",
    payment_ledger: "text",
    leads: "text",
    users: "text",
  };
  private cache = new DataCache(5_000);

  constructor() {
    this.ready = (async () => {
      await ensureTables();
      this.idModes = await detectIdModes();
    })();
  }

  private async waitForReady() {
    await this.ready;
  }

  private usesNumericId(table: EntityTable): boolean {
    return this.idModes[table] === "numeric";
  }

  private convertId(table: EntityTable, id: string): string | number {
    if (!this.usesNumericId(table)) {
      return id;
    }
    const numericId = Number(id);
    if (!Number.isFinite(numericId)) {
      throw new Error(`Invalid ${table} id: ${id}`);
    }
    return numericId;
  }

  // Whole-list requests already know their size, so only paged requests pay
  // for a separate COUNT round trip to the database.
  private async countRows(countSql: string, limit: number | null, offset: number, fetched: number): Promise<number> {
    if (limit === null) return offset + fetched;
    const { rows } = await pool.query<{ count: string }>(countSql);
    return parseInt(rows[0]?.count || "0", 10);
  }

  // Patients
  async getPatients(): Promise<Patient[]> {
    await this.waitForReady();
    const cached = this.cache.get<Patient[]>("patients");
    if (cached) {
      return cached;
    }
    const { rows } = await pool.query<DbPatientRow>(
      "SELECT id, name, phone, registration_date FROM patients ORDER BY registration_date DESC"
    );
    const patients = rows.map(mapPatient);
    this.cache.set("patients", patients);
    return patients;
  }

  async getPatient(id: string): Promise<Patient | undefined> {
    await this.waitForReady();
    const normalizedId = normalizeId(id);
    const cacheKey = `patient:${normalizedId}`;
    const cached = this.cache.get<Patient>(cacheKey);
    if (cached) {
      return cached;
    }
    const dbId = this.convertId("patients", id);
    const { rows } = await pool.query<DbPatientRow>(
      "SELECT id, name, phone, registration_date FROM patients WHERE id = $1",
      [dbId]
    );
    const patient = rows[0] ? mapPatient(rows[0]) : undefined;
    if (patient) {
      this.cache.set(cacheKey, patient);
    }
    return patient;
  }

  async createPatient(insertPatient: InsertPatient): Promise<Patient> {
    await this.waitForReady();
    const useNumericId = this.usesNumericId("patients");
    const query = useNumericId
      ? `INSERT INTO patients (name, phone, registration_date)
         VALUES ($1, $2, $3)
         RETURNING id, name, phone, registration_date`
      : `INSERT INTO patients (id, name, phone, registration_date)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, phone, registration_date`;
    const params = useNumericId
      ? [insertPatient.name, insertPatient.phone, insertPatient.registrationDate]
      : [randomUUID(), insertPatient.name, insertPatient.phone, insertPatient.registrationDate];
    const { rows } = await pool.query<DbPatientRow>(query, params);
    const patient = mapPatient(rows[0]);
    this.cache.invalidate("patients");
    this.cache.invalidate("patient:");
    return patient;
  }

  // Patient photos
  async getPatientPhotos(patientId: string): Promise<StoredPatientPhoto[]> {
    await this.waitForReady();
    const { rows } = await pool.query<DbPatientPhotoRow>(
      `SELECT id, patient_id, storage_key, file_name, mime_type, size_bytes, captured_at, uploaded_at
       FROM patient_photos
       WHERE patient_id = $1
       ORDER BY captured_at ASC, uploaded_at ASC`,
      [normalizeId(patientId)],
    );
    return rows.map(mapPatientPhoto);
  }

  async getPatientPhoto(id: string): Promise<StoredPatientPhoto | undefined> {
    await this.waitForReady();
    const { rows } = await pool.query<DbPatientPhotoRow>(
      `SELECT id, patient_id, storage_key, file_name, mime_type, size_bytes, captured_at, uploaded_at
       FROM patient_photos
       WHERE id = $1`,
      [id],
    );
    return rows[0] ? mapPatientPhoto(rows[0]) : undefined;
  }

  async createPatientPhoto(
    photo: Omit<StoredPatientPhoto, "id" | "uploadedAt">,
  ): Promise<StoredPatientPhoto> {
    await this.waitForReady();
    const { rows } = await pool.query<DbPatientPhotoRow>(
      `INSERT INTO patient_photos
        (id, patient_id, storage_key, file_name, mime_type, size_bytes, captured_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, patient_id, storage_key, file_name, mime_type, size_bytes, captured_at, uploaded_at`,
      [
        randomUUID(),
        normalizeId(photo.patientId),
        photo.storageKey,
        photo.fileName,
        photo.mimeType,
        photo.sizeBytes,
        photo.capturedAt,
      ],
    );
    return mapPatientPhoto(rows[0]);
  }

  async deletePatientPhoto(id: string): Promise<StoredPatientPhoto | undefined> {
    await this.waitForReady();
    const { rows } = await pool.query<DbPatientPhotoRow>(
      `DELETE FROM patient_photos
       WHERE id = $1
       RETURNING id, patient_id, storage_key, file_name, mime_type, size_bytes, captured_at, uploaded_at`,
      [id],
    );
    return rows[0] ? mapPatientPhoto(rows[0]) : undefined;
  }

  async updatePatient(id: string, insertPatient: InsertPatient): Promise<Patient | undefined> {
    await this.waitForReady();
    const { rows } = await pool.query<DbPatientRow>(
      `UPDATE patients
       SET name = $1, phone = $2, registration_date = $3
       WHERE id = $4
       RETURNING id, name, phone, registration_date`,
      [insertPatient.name, insertPatient.phone, insertPatient.registrationDate, id]
    );
    const patient = rows[0] ? mapPatient(rows[0]) : undefined;
    if (patient) {
      this.cache.invalidate("patients");
      this.cache.invalidate("patient:");
    }
    return patient;
  }

  async deletePatient(id: string, deletedBy = "unknown"): Promise<boolean> {
    await this.waitForReady();
    const dbId = this.convertId("patients", id);

    // 1. Get all bills for this patient to restore medicine stock
    const { rows: patientBills } = await pool.query<DbBillRow>(
      "SELECT * FROM bills WHERE patient_id = $1 AND deleted_at IS NULL",
      [dbId]
    );

    // 2. Restore stock for each bill
    for (const row of patientBills) {
      const bill = mapBill(row);
      for (const med of bill.medicines) {
        if (med.medicineId && med.quantity > 0) {
          try {
            await this.updateMedicineStock(med.medicineId, med.quantity);
          } catch (e) {
            console.error(`Failed to restore stock for medicine ${med.medicineId} in bill ${bill.id}`, e);
          }
        }
      }
    }

    // 3. Delete photo metadata. Photo objects are removed by the route before this method runs.
    await pool.query("DELETE FROM patient_photos WHERE patient_id = $1", [normalizeId(id)]);

    // 4. Archive the patient's bills for the audit trail and delete the patient in one atomic
    // statement (Cascade will delete bills and visits)
    const result = await pool.query(
      `WITH archived AS (${this.archiveBillsSql("patient_id")})
       DELETE FROM patients WHERE id = $1`,
      [dbId, "Patient deleted", deletedBy]
    );
    const success = (result.rowCount ?? 0) > 0;

    if (success) {
      this.cache.invalidate("patients");
      this.cache.invalidate(`patient:${normalizeId(id)}`);
      this.cache.invalidate("bills");
      this.cache.invalidate("medicines");
      this.cache.invalidate("visits");
    }

    return success;
  }

  // Visits
  async getVisits(): Promise<Visit[]> {
    await this.waitForReady();
    const cached = this.cache.get<Visit[]>("visits:all");
    if (cached) {
      return cached;
    }
    const { rows } = await pool.query<DbVisitRow>(
      "SELECT id, patient_id, date, complaints, diagnosis, visit_number FROM visits ORDER BY date DESC, visit_number DESC"
    );
    const visits = rows.map(mapVisit);
    this.cache.set("visits:all", visits);
    return visits;
  }

  async getVisitsByPatient(patientId: string): Promise<Visit[]> {
    await this.waitForReady();
    const normalizedPatientId = normalizeId(patientId);
    const cacheKey = `visits: patient: ${normalizedPatientId}`;
    const cached = this.cache.get<Visit[]>(cacheKey);
    if (cached) {
      return cached;
    }
    const dbPatientId = this.convertId("patients", patientId);
    const { rows } = await pool.query<DbVisitRow>(
      "SELECT id, patient_id, date, complaints, diagnosis, visit_number FROM visits WHERE patient_id = $1 ORDER BY visit_number DESC",
      [dbPatientId]
    );
    const visits = rows.map(mapVisit);
    this.cache.set(cacheKey, visits);
    return visits;
  }

  async createVisit(insertVisit: InsertVisit): Promise<Visit> {
    await this.waitForReady();
    const patientIdValue = this.convertId("patients", insertVisit.patientId);
    const [{ visit_number }] = (
      await pool.query<{ visit_number: number }>(
        `SELECT COALESCE(MAX(visit_number), 0) + 1 AS visit_number
         FROM visits
         WHERE patient_id = $1`,
        [patientIdValue]
      )
    ).rows;

    const visitNumber = Number(visit_number ?? 1);
    const usesNumericVisitId = this.usesNumericId("visits");
    const insertQuery = usesNumericVisitId
      ? `INSERT INTO visits(patient_id, date, complaints, diagnosis, visit_number)
         VALUES($1, $2, $3, $4, $5)
         RETURNING id, patient_id, date, complaints, diagnosis, visit_number`
      : `INSERT INTO visits(id, patient_id, date, complaints, diagnosis, visit_number)
         VALUES($1, $2, $3, $4, $5, $6)
         RETURNING id, patient_id, date, complaints, diagnosis, visit_number`;
    const insertParams = usesNumericVisitId
      ? [patientIdValue, insertVisit.date, insertVisit.complaints, insertVisit.diagnosis, visitNumber]
      : [
        randomUUID(),
        patientIdValue,
        insertVisit.date,
        insertVisit.complaints,
        insertVisit.diagnosis,
        visitNumber,
      ];
    const { rows } = await pool.query<DbVisitRow>(insertQuery, insertParams);
    const visit = mapVisit(rows[0]);
    this.cache.invalidate("visits");
    this.cache.invalidate(`visits: patient: ${normalizeId(insertVisit.patientId)
      } `);
    return visit;
  }

  async updateVisit(id: string, insertVisit: InsertVisit): Promise<Visit | undefined> {
    await this.waitForReady();
    const dbVisitId = this.convertId("visits", id);
    const { rows } = await pool.query<DbVisitRow>(
      `UPDATE visits
       SET date = $2,
            complaints = $3,
            diagnosis = $4
       WHERE id = $1
       RETURNING id, patient_id, date, complaints, diagnosis, visit_number`,
      [dbVisitId, insertVisit.date, insertVisit.complaints, insertVisit.diagnosis]
    );
    const visit = rows[0] ? mapVisit(rows[0]) : undefined;
    if (visit) {
      this.cache.invalidate("visits");
      this.cache.invalidate(`visits: patient:${visit.patientId} `);
    }
    return visit;
  }

  // Medicines
  async getMedicines(): Promise<Medicine[]> {
    await this.waitForReady();
    const cached = this.cache.get<Medicine[]>("medicines");
    if (cached) {
      return cached;
    }
    const { rows } = await pool.query<DbMedicineRow>(
      "SELECT id, name, purchase_cost, selling_price, quantity FROM medicines ORDER BY name ASC"
    );
    const medicines = rows.map(mapMedicine);
    this.cache.set("medicines", medicines);
    return medicines;
  }

  async getMedicine(id: string): Promise<Medicine | undefined> {
    await this.waitForReady();
    const normalizedId = normalizeId(id);
    const cacheKey = `medicine:${normalizedId} `;
    const cached = this.cache.get<Medicine>(cacheKey);
    if (cached) {
      return cached;
    }
    const dbId = this.convertId("medicines", id);
    const { rows } = await pool.query<DbMedicineRow>(
      "SELECT id, name, purchase_cost, selling_price, quantity FROM medicines WHERE id = $1",
      [dbId]
    );
    const medicine = rows[0] ? mapMedicine(rows[0]) : undefined;
    if (medicine) {
      this.cache.set(cacheKey, medicine);
    }
    return medicine;
  }

  async createMedicine(insertMedicine: InsertMedicine): Promise<Medicine> {
    await this.waitForReady();
    const useNumericId = this.usesNumericId("medicines");
    const query = useNumericId
      ? `INSERT INTO medicines(name, purchase_cost, selling_price, quantity)
          VALUES($1, $2, $3, $4)
         RETURNING id, name, purchase_cost, selling_price, quantity`
      : `INSERT INTO medicines(id, name, purchase_cost, selling_price, quantity)
          VALUES($1, $2, $3, $4, $5)
         RETURNING id, name, purchase_cost, selling_price, quantity`;
    const params = useNumericId
      ? [insertMedicine.name, insertMedicine.purchaseCost, insertMedicine.sellingPrice, insertMedicine.quantity]
      : [
        randomUUID(),
        insertMedicine.name,
        insertMedicine.purchaseCost,
        insertMedicine.sellingPrice,
        insertMedicine.quantity,
      ];
    const { rows } = await pool.query<DbMedicineRow>(query, params);
    const medicine = mapMedicine(rows[0]);
    this.cache.invalidate("medicines");
    this.cache.invalidate("medicine:");
    return medicine;
  }

  async updateMedicine(id: string, insertMedicine: InsertMedicine): Promise<Medicine | undefined> {
    await this.waitForReady();
    const dbId = this.convertId("medicines", id);
    const { rows } = await pool.query<DbMedicineRow>(
      `UPDATE medicines
       SET name = $2,
            purchase_cost = $3,
            selling_price = $4,
            quantity = $5
       WHERE id = $1
       RETURNING id, name, purchase_cost, selling_price, quantity`,
      [dbId, insertMedicine.name, insertMedicine.purchaseCost, insertMedicine.sellingPrice, insertMedicine.quantity]
    );
    const medicine = rows[0] ? mapMedicine(rows[0]) : undefined;
    if (medicine) {
      this.cache.invalidate("medicines");
      this.cache.invalidate(`medicine:${medicine.id} `);
    }
    return medicine;
  }

  async deleteMedicine(id: string): Promise<boolean> {
    await this.waitForReady();
    const dbId = this.convertId("medicines", id);
    const result = await pool.query("DELETE FROM medicines WHERE id = $1", [dbId]);
    const success = (result.rowCount ?? 0) > 0;
    if (success) {
      this.cache.invalidate("medicines");
      this.cache.invalidate(`medicine:${normalizeId(id)} `);
    }
    return success;
  }

  async updateMedicineStock(id: string, quantityChange: number): Promise<Medicine | undefined> {
    await this.waitForReady();
    const dbId = this.convertId("medicines", id);
    const { rows } = await pool.query<DbMedicineRow>(
      `UPDATE medicines
       SET quantity = GREATEST(0, quantity + $2)
       WHERE id = $1
       RETURNING id, name, purchase_cost, selling_price, quantity`,
      [dbId, quantityChange]
    );
    const medicine = rows[0] ? mapMedicine(rows[0]) : undefined;
    if (medicine) {
      this.cache.invalidate("medicines");
      this.cache.invalidate(`medicine:${medicine.id} `);
    }
    return medicine;
  }

  // Treatments
  async getTreatments(): Promise<Treatment[]> {
    await this.waitForReady();
    const cached = this.cache.get<Treatment[]>("treatments");
    if (cached) {
      return cached;
    }
    const { rows } = await pool.query<DbTreatmentRow>(
      "SELECT id, name, default_price FROM treatments ORDER BY name ASC"
    );
    const treatments = rows.map(mapTreatment);
    this.cache.set("treatments", treatments);
    return treatments;
  }

  async getTreatment(id: string): Promise<Treatment | undefined> {
    await this.waitForReady();
    const normalizedId = normalizeId(id);
    const cacheKey = `treatment:${normalizedId} `;
    const cached = this.cache.get<Treatment>(cacheKey);
    if (cached) {
      return cached;
    }
    const dbId = this.convertId("treatments", id);
    const { rows } = await pool.query<DbTreatmentRow>(
      "SELECT id, name, default_price FROM treatments WHERE id = $1",
      [dbId]
    );
    const treatment = rows[0] ? mapTreatment(rows[0]) : undefined;
    if (treatment) {
      this.cache.set(cacheKey, treatment);
    }
    return treatment;
  }

  async createTreatment(insertTreatment: InsertTreatment): Promise<Treatment> {
    await this.waitForReady();
    const useNumericId = this.usesNumericId("treatments");
    const query = useNumericId
      ? `INSERT INTO treatments(name, default_price)
          VALUES($1, $2)
         RETURNING id, name, default_price`
      : `INSERT INTO treatments(id, name, default_price)
          VALUES($1, $2, $3)
         RETURNING id, name, default_price`;
    const params = useNumericId
      ? [insertTreatment.name, insertTreatment.defaultPrice]
      : [randomUUID(), insertTreatment.name, insertTreatment.defaultPrice];
    const { rows } = await pool.query<DbTreatmentRow>(query, params);
    const treatment = mapTreatment(rows[0]);
    this.cache.invalidate("treatments");
    this.cache.invalidate("treatment:");
    return treatment;
  }

  async updateTreatment(id: string, insertTreatment: InsertTreatment): Promise<Treatment | undefined> {
    await this.waitForReady();
    const dbId = this.convertId("treatments", id);
    const { rows } = await pool.query<DbTreatmentRow>(
      `UPDATE treatments
       SET name = $2,
            default_price = $3
       WHERE id = $1
       RETURNING id, name, default_price`,
      [dbId, insertTreatment.name, insertTreatment.defaultPrice]
    );
    const treatment = rows[0] ? mapTreatment(rows[0]) : undefined;
    if (treatment) {
      this.cache.invalidate("treatments");
      this.cache.invalidate(`treatment:${treatment.id} `);
    }
    return treatment;
  }

  async deleteTreatment(id: string): Promise<boolean> {
    await this.waitForReady();
    const dbId = this.convertId("treatments", id);
    const result = await pool.query("DELETE FROM treatments WHERE id = $1", [dbId]);
    const success = (result.rowCount ?? 0) > 0;
    if (success) {
      this.cache.invalidate("treatments");
      this.cache.invalidate(`treatment:${normalizeId(id)} `);
    }
    return success;
  }

  // Bills
  async getBills(): Promise<Bill[]> {
    await this.waitForReady();
    const cached = this.cache.get<Bill[]>("bills");
    if (cached) {
      return cached;
    }
    const { rows } = await pool.query<DbBillRow>(
      `SELECT id, patient_id, patient_name, date, treatments, medicines,
            treatment_total, medicine_total, grand_total, discount, final_amount, amount_paid, pending_amount
       FROM bills
       WHERE deleted_at IS NULL
       ORDER BY date DESC`
    );
    const bills = rows.map(mapBill);
    this.cache.set("bills", bills);
    return bills;
  }

  async getBill(id: string): Promise<Bill | undefined> {
    await this.waitForReady();
    const normalizedId = normalizeId(id);
    const cacheKey = `bill:${normalizedId} `;
    const cached = this.cache.get<Bill>(cacheKey);
    if (cached) {
      return cached;
    }
    const dbId = this.convertId("bills", id);
    const { rows } = await pool.query<DbBillRow>(
      `SELECT id, patient_id, patient_name, date, treatments, medicines,
            treatment_total, medicine_total, grand_total, discount, final_amount, amount_paid, pending_amount
       FROM bills
       WHERE id = $1 AND deleted_at IS NULL`,
      [dbId]
    );
    const bill = rows[0] ? mapBill(rows[0]) : undefined;
    if (bill) {
      this.cache.set(cacheKey, bill);
    }
    return bill;
  }

  async createBill(insertBill: InsertBill, patientName: string): Promise<Bill> {
    await this.waitForReady();
    try {
      const patientIdValue = this.convertId("patients", insertBill.patientId);
      const pendingAmount = Math.max(0, insertBill.finalAmount - insertBill.amountPaid);
      const useNumericId = this.usesNumericId("bills");
      const query = useNumericId
        ? `INSERT INTO bills(
              patient_id,
              patient_name,
              date,
              treatments,
              medicines,
              treatment_total,
              medicine_total,
              grand_total,
              discount,
              final_amount,
              amount_paid,
              pending_amount
            )
          VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING id, patient_id, patient_name, date, treatments, medicines,
            treatment_total, medicine_total, grand_total, discount, final_amount, amount_paid, pending_amount`
        : `INSERT INTO bills(
              id,
              patient_id,
              patient_name,
              date,
              treatments,
              medicines,
              treatment_total,
              medicine_total,
              grand_total,
              discount,
              final_amount,
              amount_paid,
              pending_amount
            )
          VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING id, patient_id, patient_name, date, treatments, medicines,
            treatment_total, medicine_total, grand_total, discount, final_amount, amount_paid, pending_amount`;
      const params = useNumericId
        ? [
          patientIdValue,
          patientName,
          insertBill.date,
          JSON.stringify(insertBill.treatments || []),
          JSON.stringify(insertBill.medicines || []),
          insertBill.treatmentTotal,
          insertBill.medicineTotal,
          insertBill.grandTotal,
          insertBill.discount,
          insertBill.finalAmount,
          insertBill.amountPaid,
          pendingAmount,
        ]
        : [
          randomUUID(),
          patientIdValue,
          patientName,
          insertBill.date,
          JSON.stringify(insertBill.treatments || []),
          JSON.stringify(insertBill.medicines || []),
          insertBill.treatmentTotal,
          insertBill.medicineTotal,
          insertBill.grandTotal,
          insertBill.discount,
          insertBill.finalAmount,
          insertBill.amountPaid,
          pendingAmount,
        ];
      const { rows } = await pool.query<DbBillRow>(query, params);
      if (!rows[0]) {
        throw new Error("Failed to create bill - no rows returned");
      }
      const bill = mapBill(rows[0]);
      this.cache.invalidate("bills");
      this.cache.invalidate("bill:");
      return bill;
    } catch (error) {
      console.error("Error in createBill:", error);
      throw error;
    }
  }

  async createBillWithStockUpdate(insertBill: InsertBill, patientName: string): Promise<Bill> {
    await this.waitForReady();
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // 1. Validate and Update Stock
      if (insertBill.medicines && insertBill.medicines.length > 0) {
        for (const med of insertBill.medicines) {
          if (med.medicineId) {
            const dbMedId = this.convertId("medicines", med.medicineId);

            // Check stock with lock
            const { rows } = await client.query<DbMedicineRow>(
              "SELECT * FROM medicines WHERE id = $1 FOR UPDATE",
              [dbMedId]
            );

            const medicine = rows[0] ? mapMedicine(rows[0]) : undefined;

            if (!medicine) {
              throw new Error(`Medicine with ID ${med.medicineId} not found`);
            }

            if (medicine.quantity < med.quantity) {
              throw new Error(`Insufficient stock for ${medicine.name}. Available: ${medicine.quantity}, Required: ${med.quantity}`);
            }

            // Deduct stock
            await client.query(
              "UPDATE medicines SET quantity = quantity - $2 WHERE id = $1",
              [dbMedId, med.quantity]
            );
          }
        }
      }

      // 2. Create Bill
      const patientIdValue = this.convertId("patients", insertBill.patientId);
      const pendingAmount = Math.max(0, insertBill.finalAmount - insertBill.amountPaid);
      const useNumericId = this.usesNumericId("bills");

      const query = useNumericId
        ? `INSERT INTO bills(
              patient_id,
              patient_name,
              date,
              treatments,
              medicines,
              treatment_total,
              medicine_total,
              grand_total,
              discount,
              final_amount,
              amount_paid,
              pending_amount
            )
          VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING id, patient_id, patient_name, date, treatments, medicines,
            treatment_total, medicine_total, grand_total, discount, final_amount, amount_paid, pending_amount`
        : `INSERT INTO bills(
              id,
              patient_id,
              patient_name,
              date,
              treatments,
              medicines,
              treatment_total,
              medicine_total,
              grand_total,
              discount,
              final_amount,
              amount_paid,
              pending_amount
            )
          VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING id, patient_id, patient_name, date, treatments, medicines,
            treatment_total, medicine_total, grand_total, discount, final_amount, amount_paid, pending_amount`;

      const params = useNumericId
        ? [
          patientIdValue,
          patientName,
          insertBill.date,
          JSON.stringify(insertBill.treatments || []),
          JSON.stringify(insertBill.medicines || []),
          insertBill.treatmentTotal,
          insertBill.medicineTotal,
          insertBill.grandTotal,
          insertBill.discount,
          insertBill.finalAmount,
          insertBill.amountPaid,
          pendingAmount,
        ]
        : [
          randomUUID(),
          patientIdValue,
          patientName,
          insertBill.date,
          JSON.stringify(insertBill.treatments || []),
          JSON.stringify(insertBill.medicines || []),
          insertBill.treatmentTotal,
          insertBill.medicineTotal,
          insertBill.grandTotal,
          insertBill.discount,
          insertBill.finalAmount,
          insertBill.amountPaid,
          pendingAmount,
        ];

      const { rows } = await client.query<DbBillRow>(query, params);

      if (!rows[0]) {
        throw new Error("Failed to create bill - no rows returned");
      }

      await client.query('COMMIT');

      const bill = mapBill(rows[0]);

      // Invalidate caches
      this.cache.invalidate("bills");
      this.cache.invalidate("bill:");
      this.cache.invalidate("medicines"); // Stocks changed
      this.cache.invalidate("medicine:");

      return bill;

    } catch (error) {
      await client.query('ROLLBACK');
      console.error("Error in createBillWithStockUpdate:", error);
      throw error;
    } finally {
      client.release();
    }
  }
  async updateBill(id: string, insertBill: InsertBill, patientName: string): Promise<Bill | undefined> {
    await this.waitForReady();
    const dbId = this.convertId("bills", id);
    const pendingAmount = Math.max(0, insertBill.finalAmount - insertBill.amountPaid);
    const { rows } = await pool.query<DbBillRow>(
      `UPDATE bills
       SET patient_id = $2,
            patient_name = $3,
            date = $4,
            treatments = $5,
            medicines = $6,
            treatment_total = $7,
            medicine_total = $8,
            grand_total = $9,
            discount = $10,
            final_amount = $11,
            amount_paid = $12,
            pending_amount = $13
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, patient_id, patient_name, date, treatments, medicines,
            treatment_total, medicine_total, grand_total, discount, final_amount, amount_paid, pending_amount`,
      [
        dbId,
        this.convertId("patients", insertBill.patientId),
        patientName,
        insertBill.date,
        JSON.stringify(insertBill.treatments),
        JSON.stringify(insertBill.medicines),
        insertBill.treatmentTotal,
        insertBill.medicineTotal,
        insertBill.grandTotal,
        insertBill.discount,
        insertBill.finalAmount,
        insertBill.amountPaid,
        pendingAmount,
      ]
    );
    const bill = rows[0] ? mapBill(rows[0]) : undefined;
    if (bill) {
      this.cache.invalidate("bills");
      this.cache.invalidate("bill:");
    }
    return bill;
  }

  async updateBillPayment(id: string, amountPaid: number): Promise<Bill | undefined> {
    await this.waitForReady();
    const dbId = this.convertId("bills", id);
    const { rows } = await pool.query<DbBillRow>(
      `UPDATE bills
       SET amount_paid = $2,
            pending_amount = GREATEST(0, final_amount - $2)
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, patient_id, patient_name, date, treatments, medicines,
            treatment_total, medicine_total, grand_total, discount, final_amount, amount_paid, pending_amount`,
      [dbId, amountPaid]
    );
    const bill = rows[0] ? mapBill(rows[0]) : undefined;
    if (bill) {
      this.cache.invalidate("bills");
      this.cache.invalidate("bill:");
    }
    return bill;
  }

  // SQL that copies bills (and their payment ledger entries, which cascade away with the bill)
  // into deleted_bills. Parameters: $1 = bill id or patient id, $2 = reason, $3 = deleted by.
  //
  // It is used as a data-modifying CTE next to the actual delete, so the archive and the delete
  // run as ONE statement: atomic without BEGIN/COMMIT, and a single round trip to the database
  // (an explicit transaction costs ~5 round trips, which is slow against a remote Neon instance).
  private archiveBillsSql(where: "id" | "patient_id"): string {
    return `INSERT INTO deleted_bills (
         bill_id, patient_id, patient_name, date, treatments, medicines,
         treatment_total, medicine_total, grand_total, discount, final_amount,
         amount_paid, pending_amount, payments, delete_reason, deleted_by
       )
       SELECT b.id::text, b.patient_id::text, b.patient_name, b.date, b.treatments, b.medicines,
              b.treatment_total, b.medicine_total, b.grand_total, b.discount, b.final_amount,
              b.amount_paid, b.pending_amount,
              COALESCE((
                SELECT jsonb_agg(jsonb_build_object('amount', p.amount, 'date', p.date, 'paymentMode', p.payment_mode) ORDER BY p.date)
                FROM payment_ledger p WHERE p.bill_id = b.id
              ), '[]'::jsonb),
              $2, $3
       FROM bills b WHERE b.${where} = $1 AND b.deleted_at IS NULL
       RETURNING 1`;
  }

  async deleteBill(id: string, deletedBy = "unknown"): Promise<boolean> {
    await this.waitForReady();
    const dbId = this.convertId("bills", id);
    // Archive + soft delete in one statement: keep the row for records, hide it from every read
    const result = await pool.query(
      `WITH archived AS (${this.archiveBillsSql("id")})
       UPDATE bills SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL`,
      [dbId, "Bill deleted", deletedBy]
    );
    const success = (result.rowCount ?? 0) > 0;
    if (success) {
      this.cache.invalidate("bills");
      this.cache.invalidate("bill:");
      this.cache.invalidate("payment_ledgers");
    }
    return success;
  }

  async getDeletedBills(): Promise<DeletedBillSummary[]> {
    await this.waitForReady();
    // Summary columns only: the treatments/medicines/payments JSON is the bulk of each row
    // and the audit table never shows it.
    const { rows } = await pool.query(
      `SELECT bill_id, patient_id, patient_name, date, treatment_total, medicine_total,
              grand_total, discount, final_amount, amount_paid, pending_amount,
              delete_reason, deleted_by, deleted_at
       FROM deleted_bills
       ORDER BY deleted_at DESC`
    );
    return rows.map((row) => {
      const finalAmount = Number(row.final_amount) || Number(row.grand_total) || 0;
      const amountPaid = Number(row.amount_paid) || 0;
      const pendingAmount = Number(row.pending_amount) || 0;
      const paymentStatus: DeletedBill["paymentStatus"] =
        pendingAmount <= 0 ? "Paid" : amountPaid > 0 ? "Partial" : "Pending";
      return {
        id: String(row.bill_id),
        patientId: row.patient_id ? String(row.patient_id) : "",
        patientName: row.patient_name,
        date: row.date,
        treatmentTotal: Number(row.treatment_total),
        medicineTotal: Number(row.medicine_total),
        grandTotal: Number(row.grand_total),
        discount: Number(row.discount) || 0,
        finalAmount,
        amountPaid,
        pendingAmount,
        paymentStatus,
        deletedAt: new Date(row.deleted_at).toISOString(),
        deletedBy: row.deleted_by,
        deleteReason: row.delete_reason,
      };
    });
  }

  async updatePatientBillsName(patientId: string, patientName: string): Promise<void> {
    await this.waitForReady();
    const dbPatientId = this.convertId("patients", patientId);
    await pool.query(
      "UPDATE bills SET patient_name = $1 WHERE patient_id = $2",
      [patientName, dbPatientId]
    );
    this.cache.invalidate("bills");
    this.cache.invalidate("bill:");
  }

  // Expenses
  async getExpenses(): Promise<Expense[]> {
    await this.waitForReady();
    const cached = this.cache.get<Expense[]>("expenses");
    if (cached) {
      return cached;
    }
    const { rows } = await pool.query<DbExpenseRow>(
      "SELECT id, description, amount, date, category FROM expenses ORDER BY date DESC"
    );
    const expenses = rows.map(mapExpense);
    this.cache.set("expenses", expenses);
    return expenses;
  }

  async getExpense(id: string): Promise<Expense | undefined> {
    await this.waitForReady();
    const normalizedId = normalizeId(id);
    const cacheKey = `expense: ${ normalizedId } `;
    const cached = this.cache.get<Expense>(cacheKey);
    if (cached) {
      return cached;
    }
    const dbId = this.convertId("expenses", id);
    const { rows } = await pool.query<DbExpenseRow>(
      "SELECT id, description, amount, date, category FROM expenses WHERE id = $1",
      [dbId]
    );
    const expense = rows[0] ? mapExpense(rows[0]) : undefined;
    if (expense) {
      this.cache.set(cacheKey, expense);
    }
    return expense;
  }

  async createExpense(insertExpense: InsertExpense): Promise<Expense> {
    await this.waitForReady();
    const useNumericId = this.usesNumericId("expenses");
    const query = useNumericId
      ? `INSERT INTO expenses(description, amount, date, category)
          VALUES($1, $2, $3, $4)
         RETURNING id, description, amount, date, category`
      : `INSERT INTO expenses(id, description, amount, date, category)
          VALUES($1, $2, $3, $4, $5)
         RETURNING id, description, amount, date, category`;
    const params = useNumericId
      ? [insertExpense.description, insertExpense.amount, insertExpense.date, insertExpense.category]
      : [
        randomUUID(),
        insertExpense.description,
        insertExpense.amount,
        insertExpense.date,
        insertExpense.category,
      ];
    const { rows } = await pool.query<DbExpenseRow>(query, params);
    const expense = mapExpense(rows[0]);
    this.cache.invalidate("expenses");
    this.cache.invalidate("expense:");
    return expense;
  }

  async updateExpense(id: string, insertExpense: InsertExpense): Promise<Expense | undefined> {
    await this.waitForReady();
    const dbId = this.convertId("expenses", id);
    const { rows } = await pool.query<DbExpenseRow>(
      `UPDATE expenses
       SET description = $2,
            amount = $3,
            date = $4,
            category = $5
       WHERE id = $1
       RETURNING id, description, amount, date, category`,
      [dbId, insertExpense.description, insertExpense.amount, insertExpense.date, insertExpense.category]
    );
    const expense = rows[0] ? mapExpense(rows[0]) : undefined;
    if (expense) {
      this.cache.invalidate("expenses");
      this.cache.invalidate(`expense: ${ expense.id } `);
    }
    return expense;
  }

  async deleteExpense(id: string): Promise<boolean> {
    await this.waitForReady();
    const dbId = this.convertId("expenses", id);
    const result = await pool.query("DELETE FROM expenses WHERE id = $1", [dbId]);
    const success = (result.rowCount ?? 0) > 0;
    if (success) {
      this.cache.invalidate("expenses");
      this.cache.invalidate(`expense: ${ normalizeId(id) } `);
    }
    return success;
  }

  // ==================== PAGINATION METHODS ====================

  async getPatientsPaginated(
    limit: number | null = null,
    offset: number = 0
  ): Promise<{ data: Patient[]; total: number }> {
    await this.waitForReady();
    const { rows } = await pool.query<DbPatientRow>(
      `SELECT id, name, phone, registration_date FROM patients 
       ORDER BY registration_date DESC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    const data = rows.map(mapPatient);
    const total = await this.countRows("SELECT COUNT(*) as count FROM patients", limit, offset, data.length);
    return { data, total };
  }

  async getMedicinesPaginated(
    limit: number | null = null,
    offset: number = 0
  ): Promise<{ data: Medicine[]; total: number }> {
    await this.waitForReady();
    const { rows } = await pool.query<DbMedicineRow>(
      `SELECT id, name, purchase_cost, selling_price, quantity FROM medicines 
       ORDER BY name ASC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    const data = rows.map(mapMedicine);
    const total = await this.countRows("SELECT COUNT(*) as count FROM medicines", limit, offset, data.length);
    return { data, total };
  }

  async getTreatmentsPaginated(
    limit: number | null = null,
    offset: number = 0
  ): Promise<{ data: Treatment[]; total: number }> {
    await this.waitForReady();
    const { rows } = await pool.query<DbTreatmentRow>(
      `SELECT id, name, default_price FROM treatments 
       ORDER BY name ASC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    const data = rows.map(mapTreatment);
    const total = await this.countRows("SELECT COUNT(*) as count FROM treatments", limit, offset, data.length);
    return { data, total };
  }

  async getBillsPaginated(
    limit: number | null = null,
    offset: number = 0
  ): Promise<{ data: Bill[]; total: number }> {
    await this.waitForReady();
    const { rows } = await pool.query<DbBillRow>(
      `SELECT id, patient_id, patient_name, date, treatments, medicines,
            treatment_total, medicine_total, grand_total, discount, final_amount, amount_paid, pending_amount
       FROM bills
       WHERE deleted_at IS NULL
       ORDER BY date DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    const data = rows.map(mapBill);
    const total = await this.countRows("SELECT COUNT(*) as count FROM bills WHERE deleted_at IS NULL", limit, offset, data.length);
    return { data, total };
  }

  async getExpensesPaginated(
    limit: number | null = null,
    offset: number = 0
  ): Promise<{ data: Expense[]; total: number }> {
    await this.waitForReady();
    const { rows } = await pool.query<DbExpenseRow>(
      `SELECT id, description, amount, date, category FROM expenses 
       ORDER BY date DESC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    const data = rows.map(mapExpense);
    const total = await this.countRows("SELECT COUNT(*) as count FROM expenses", limit, offset, data.length);
    return { data, total };
  }

  // Appointments
  async getAppointments(): Promise<Appointment[]> {
    await this.waitForReady();
    const cached = this.cache.get<Appointment[]>("appointments");
    if (cached) {
      return cached;
    }
    const { rows } = await pool.query<DbAppointmentRow>(
      `SELECT a.id, a.patient_id, p.name as patient_name, a.date, a.time, a.reason, a.status 
       FROM appointments a
       LEFT JOIN patients p ON a.patient_id = p.id
       ORDER BY a.date ASC, a.time ASC`
    );
    const appointments = rows.map(mapAppointment);
    this.cache.set("appointments", appointments);
    return appointments;
  }

  async getAppointment(id: string): Promise<Appointment | undefined> {
    await this.waitForReady();
    const normalizedId = normalizeId(id);
    const cacheKey = `appointment: ${ normalizedId }`;
    const cached = this.cache.get<Appointment>(cacheKey);
    if (cached) {
      return cached;
    }
    const dbId = this.convertId("appointments", id);
    const { rows } = await pool.query<DbAppointmentRow>(
      `SELECT a.id, a.patient_id, p.name as patient_name, a.date, a.time, a.reason, a.status 
       FROM appointments a
       LEFT JOIN patients p ON a.patient_id = p.id
       WHERE a.id = $1`,
      [dbId]
    );
    const appointment = rows[0] ? mapAppointment(rows[0]) : undefined;
    if (appointment) {
      this.cache.set(cacheKey, appointment);
    }
    return appointment;
  }

  async getAppointmentsByPatient(patientId: string): Promise<Appointment[]> {
    await this.waitForReady();
    const normalizedPatientId = normalizeId(patientId);
    const cacheKey = `appointments: patient: ${ normalizedPatientId }`;
    const cached = this.cache.get<Appointment[]>(cacheKey);
    if (cached) {
      return cached;
    }
    const dbPatientId = this.convertId("patients", patientId);
    const { rows } = await pool.query<DbAppointmentRow>(
      `SELECT a.id, a.patient_id, p.name as patient_name, a.date, a.time, a.reason, a.status 
       FROM appointments a
       LEFT JOIN patients p ON a.patient_id = p.id
       WHERE a.patient_id = $1
       ORDER BY a.date ASC, a.time ASC`,
      [dbPatientId]
    );
    const appointments = rows.map(mapAppointment);
    this.cache.set(cacheKey, appointments);
    return appointments;
  }

  async createAppointment(insert: InsertAppointment): Promise<Appointment> {
    await this.waitForReady();
    const useNumericId = this.usesNumericId("appointments");
    const query = useNumericId
      ? `INSERT INTO appointments(patient_id, date, time, reason, status)
         VALUES($1, $2, $3, $4, $5)
         RETURNING id, patient_id, date, time, reason, status`
      : `INSERT INTO appointments(id, patient_id, date, time, reason, status)
         VALUES($1, $2, $3, $4, $5, $6)
         RETURNING id, patient_id, date, time, reason, status`;

    const dbPatientId = this.convertId("patients", insert.patientId);

    const params = useNumericId
      ? [dbPatientId, insert.date, insert.time, insert.reason, insert.status]
      : [randomUUID(), dbPatientId, insert.date, insert.time, insert.reason, insert.status];

    const { rows } = await pool.query<DbAppointmentRow>(query, params);

    // Fetch patient name for the return object
    const patientNameQuery = await pool.query<{ name: string }>("SELECT name FROM patients WHERE id = $1", [dbPatientId]);
    const patientName = patientNameQuery.rows[0]?.name;

    const appointment = mapAppointment({
      ...rows[0],
      patient_name: patientName
    });

    this.cache.invalidate("appointments");
    this.cache.invalidate(`appointments: patient: ${ normalizeId(insert.patientId)
        } `);
    return appointment;
  }

  async updateAppointment(id: string, insert: InsertAppointment): Promise<Appointment | undefined> {
    await this.waitForReady();
    const dbId = this.convertId("appointments", id);
    const dbPatientId = this.convertId("patients", insert.patientId);

    const { rows } = await pool.query<DbAppointmentRow>(
      `UPDATE appointments
       SET patient_id = $2, date = $3, time = $4, reason = $5, status = $6
       WHERE id = $1
       RETURNING id, patient_id, date, time, reason, status`,
      [dbId, dbPatientId, insert.date, insert.time, insert.reason, insert.status]
    );

    if (!rows[0]) return undefined;

    // Fetch patient name
    const patientNameQuery = await pool.query<{ name: string }>("SELECT name FROM patients WHERE id = $1", [dbPatientId]);
    const patientName = patientNameQuery.rows[0]?.name;

    const appointment = mapAppointment({
      ...rows[0],
      patient_name: patientName
    });

    this.cache.invalidate("appointments");
    this.cache.invalidate(`appointment:${ appointment.id } `);
    this.cache.invalidate(`appointments: patient:${ normalizeId(insert.patientId) } `);
    return appointment;
  }

  async deleteAppointment(id: string): Promise<boolean> {
    await this.waitForReady();
    const dbId = this.convertId("appointments", id);

    // Get appointment to invalidate cache
    const appt = await this.getAppointment(id);

    const result = await pool.query("DELETE FROM appointments WHERE id = $1", [dbId]);
    const success = (result.rowCount ?? 0) > 0;

    if (success) {
      this.cache.invalidate("appointments");
      this.cache.invalidate(`appointment:${ normalizeId(id) } `);
      if (appt) {
        this.cache.invalidate(`appointments: patient:${ appt.patientId } `);
      }
    }
    return success;
  }

  // Payment Ledger
  async getPaymentLedgers(): Promise<PaymentLedger[]> {
    await this.waitForReady();
    const cached = this.cache.get<PaymentLedger[]>("payment_ledgers");
    if (cached) {
      return cached;
    }
    const { rows } = await pool.query<DbPaymentLedgerRow>(
      `SELECT id, bill_id, patient_id, amount, date, payment_mode FROM payment_ledger pl
       WHERE NOT EXISTS (SELECT 1 FROM bills b WHERE b.id = pl.bill_id AND b.deleted_at IS NOT NULL)
       ORDER BY date DESC`
    );
    const ledgers = rows.map(mapPaymentLedger);
    this.cache.set("payment_ledgers", ledgers);
    return ledgers;
  }

  async createPaymentLedgerEntry(insert: InsertPaymentLedger): Promise<PaymentLedger> {
    await this.waitForReady();
    const useNumericId = this.usesNumericId("payment_ledger");
    const query = useNumericId
      ? `INSERT INTO payment_ledger(bill_id, patient_id, amount, date, payment_mode)
         VALUES($1, $2, $3, $4, $5)
         RETURNING id, bill_id, patient_id, amount, date, payment_mode`
      : `INSERT INTO payment_ledger(id, bill_id, patient_id, amount, date, payment_mode)
         VALUES($1, $2, $3, $4, $5, $6)
         RETURNING id, bill_id, patient_id, amount, date, payment_mode`;

    const dbBillId = this.convertId("bills", insert.billId);
    const dbPatientId = this.convertId("patients", insert.patientId);

    const params = useNumericId
      ? [dbBillId, dbPatientId, insert.amount, insert.date, insert.paymentMode]
      : [randomUUID(), dbBillId, dbPatientId, insert.amount, insert.date, insert.paymentMode];

    const { rows } = await pool.query<DbPaymentLedgerRow>(query, params);
    const ledger = mapPaymentLedger(rows[0]);

    this.cache.invalidate("payment_ledgers");
    return ledger;
  }

  // Leads
  async getLeads(): Promise<Lead[]> {
    await this.waitForReady();
    const cached = this.cache.get<Lead[]>("leads");
    if (cached) {
      return cached;
    }
    const { rows } = await pool.query<DbLeadRow>(
      `SELECT id, name, phone, status, source, notes, inquiry_reason, inquiry_date, follow_up_1, follow_up_2, follow_ups, created_at, converted_patient_id
       FROM leads
       ORDER BY created_at DESC`
    );
    const leads = rows.map(mapLead);
    this.cache.set("leads", leads);
    return leads;
  }

  async getLeadsPaginated(
    limit: number | null = null,
    offset: number = 0
  ): Promise<{ data: Lead[]; total: number }> {
    await this.waitForReady();
    const { rows } = await pool.query<DbLeadRow>(
      `SELECT id, name, phone, status, source, notes, inquiry_reason, inquiry_date, follow_up_1, follow_up_2, follow_ups, created_at, converted_patient_id
       FROM leads 
       ORDER BY created_at DESC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    const data = rows.map(mapLead);
    const total = await this.countRows("SELECT COUNT(*) as count FROM leads", limit, offset, data.length);
    return { data, total };
  }

  async getLead(id: string): Promise<Lead | undefined> {
    await this.waitForReady();
    const normalizedId = normalizeId(id);
    const cacheKey = `lead:${normalizedId}`;
    const cached = this.cache.get<Lead>(cacheKey);
    if (cached) {
      return cached;
    }
    const dbId = this.convertId("leads", id);
    const { rows } = await pool.query<DbLeadRow>(
      `SELECT id, name, phone, status, source, notes, inquiry_reason, inquiry_date, follow_up_1, follow_up_2, follow_ups, created_at, converted_patient_id
       FROM leads WHERE id = $1`,
      [dbId]
    );
    const lead = rows[0] ? mapLead(rows[0]) : undefined;
    if (lead) {
      this.cache.set(cacheKey, lead);
    }
    return lead;
  }

  async createLead(insertLead: InsertLead): Promise<Lead> {
    await this.waitForReady();
    const useNumericId = this.usesNumericId("leads");
    const query = useNumericId
      ? `INSERT INTO leads (name, phone, status, source, notes, inquiry_reason, inquiry_date, follow_up_1, follow_up_2, follow_ups, created_at, converted_patient_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING id, name, phone, status, source, notes, inquiry_reason, inquiry_date, follow_up_1, follow_up_2, follow_ups, created_at, converted_patient_id`
      : `INSERT INTO leads (id, name, phone, status, source, notes, inquiry_reason, inquiry_date, follow_up_1, follow_up_2, follow_ups, created_at, converted_patient_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id, name, phone, status, source, notes, inquiry_reason, inquiry_date, follow_up_1, follow_up_2, follow_ups, created_at, converted_patient_id`;

    const createdAt = new Date().toISOString();
    const inquiryDate = insertLead.inquiryDate || createdAt.slice(0, 10);
    let followUps = parseLeadFollowUps(insertLead.followUps);
    if (followUps.length === 0 && (insertLead.followUp1 || insertLead.followUp2)) {
      followUps = [
        { date: "", note: insertLead.followUp1 || "" },
        ...(insertLead.followUp2 ? [{ date: "", note: insertLead.followUp2 }] : []),
      ];
    }
    const followUp1 = followUps[0]?.note ?? insertLead.followUp1 ?? "";
    const followUp2 = followUps[1]?.note ?? insertLead.followUp2 ?? "";
    const dbPatientId = insertLead.convertedPatientId ? this.convertId("patients", insertLead.convertedPatientId) : null;
    const params = useNumericId
      ? [
          insertLead.name,
          insertLead.phone || null,
          insertLead.status,
          insertLead.source || "other",
          insertLead.notes || "",
          insertLead.inquiryReason || "",
          inquiryDate,
          followUp1,
          followUp2,
          JSON.stringify(followUps),
          createdAt,
          dbPatientId,
        ]
      : [
          randomUUID(),
          insertLead.name,
          insertLead.phone || null,
          insertLead.status,
          insertLead.source || "other",
          insertLead.notes || "",
          insertLead.inquiryReason || "",
          inquiryDate,
          followUp1,
          followUp2,
          JSON.stringify(followUps),
          createdAt,
          dbPatientId,
        ];

    const { rows } = await pool.query<DbLeadRow>(query, params);
    const lead = mapLead(rows[0]);
    this.cache.invalidate("leads");
    return lead;
  }

  async updateLead(id: string, patchLead: UpdateLead): Promise<Lead | undefined> {
    await this.waitForReady();
    const dbId = this.convertId("leads", id);

    // Build the SET clause from only the fields that were sent, so a cell edit is a single
    // UPDATE. This used to SELECT the row first to merge it and then rewrite every column,
    // i.e. two round trips per edit against a remote database.
    const sets: string[] = [];
    const params: unknown[] = [];
    const setColumn = (column: string, value: unknown) => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };

    if (patchLead.name !== undefined) setColumn("name", patchLead.name);
    if (patchLead.phone !== undefined) setColumn("phone", patchLead.phone || null);
    if (patchLead.status !== undefined) setColumn("status", patchLead.status);
    if (patchLead.source !== undefined) setColumn("source", patchLead.source || "other");
    if (patchLead.notes !== undefined) setColumn("notes", patchLead.notes ?? "");
    if (patchLead.inquiryReason !== undefined) setColumn("inquiry_reason", patchLead.inquiryReason ?? "");
    if (patchLead.inquiryDate !== undefined) setColumn("inquiry_date", patchLead.inquiryDate ?? "");
    if (patchLead.convertedPatientId !== undefined) {
      setColumn(
        "converted_patient_id",
        patchLead.convertedPatientId ? this.convertId("patients", patchLead.convertedPatientId) : null
      );
    }

    let nextFollowUps: LeadFollowUp[] | undefined;
    if (patchLead.followUps !== undefined) {
      nextFollowUps = parseLeadFollowUps(patchLead.followUps);
    } else if (patchLead.followUp1 !== undefined || patchLead.followUp2 !== undefined) {
      // Callers that only send the flat follow-up columns: merge into the stored follow-ups.
      const existing = await this.getLead(id);
      if (!existing) {
        return undefined;
      }
      nextFollowUps = existing.followUps.map((f) => ({ ...f }));
      if (patchLead.followUp1 !== undefined) {
        while (nextFollowUps.length < 1) nextFollowUps.push({ date: "", note: "" });
        nextFollowUps[0] = { ...nextFollowUps[0], note: patchLead.followUp1 ?? "" };
      }
      if (patchLead.followUp2 !== undefined) {
        while (nextFollowUps.length < 2) nextFollowUps.push({ date: "", note: "" });
        nextFollowUps[1] = { ...nextFollowUps[1], note: patchLead.followUp2 ?? "" };
      }
    }
    if (nextFollowUps) {
      setColumn("follow_ups", JSON.stringify(nextFollowUps));
      setColumn("follow_up_1", nextFollowUps[0]?.note ?? "");
      setColumn("follow_up_2", nextFollowUps[1]?.note ?? "");
    }

    if (sets.length === 0) {
      return this.getLead(id);
    }

    params.push(dbId);
    const { rows } = await pool.query<DbLeadRow>(
      `UPDATE leads
       SET ${sets.join(", ")}
       WHERE id = $${params.length}
       RETURNING id, name, phone, status, source, notes, inquiry_reason, inquiry_date, follow_up_1, follow_up_2, follow_ups, created_at, converted_patient_id`,
      params
    );
    const lead = rows[0] ? mapLead(rows[0]) : undefined;
    if (lead) {
      this.cache.invalidate("leads");
      this.cache.invalidate(`lead:${normalizeId(id)}`);
    }
    return lead;
  }

  async deleteLead(id: string): Promise<boolean> {
    await this.waitForReady();
    const dbId = this.convertId("leads", id);
    const result = await pool.query("DELETE FROM leads WHERE id = $1", [dbId]);
    const success = (result.rowCount ?? 0) > 0;
    if (success) {
      this.cache.invalidate("leads");
      this.cache.invalidate(`lead:${normalizeId(id)}`);
    }
    return success;
  }

  // Users/Auth
  async getUsers(): Promise<User[]> {
    await this.waitForReady();
    const { rows } = await pool.query<DbUserRow>(
      "SELECT id, username, password_hash, role, created_at FROM users ORDER BY created_at DESC"
    );
    return rows.map(mapUser);
  }

  async getUserById(id: string): Promise<User | undefined> {
    await this.waitForReady();
    const dbId = this.convertId("users", id);
    const { rows } = await pool.query<DbUserRow>(
      "SELECT id, username, password_hash, role, created_at FROM users WHERE id = $1",
      [dbId]
    );
    return rows[0] ? mapUser(rows[0]) : undefined;
  }

  async getUserByUsername(username: string): Promise<(User & { passwordHash: string }) | undefined> {
    await this.waitForReady();
    const { rows } = await pool.query<DbUserRow>(
      "SELECT id, username, password_hash, role, created_at FROM users WHERE username = $1",
      [username]
    );
    if (!rows[0]) return undefined;
    const user = mapUser(rows[0]);
    return { ...user, passwordHash: rows[0].password_hash };
  }

  async createUser(insertUser: InsertUser & { passwordHash?: string }): Promise<User> {
    await this.waitForReady();
    const useNumericId = this.usesNumericId("users");
    const query = useNumericId
      ? `INSERT INTO users (username, password_hash, role)
         VALUES ($1, $2, $3)
         RETURNING id, username, password_hash, role, created_at`
      : `INSERT INTO users (id, username, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, username, password_hash, role, created_at`;
    
    const params = useNumericId
      ? [insertUser.username, insertUser.passwordHash || "", insertUser.role]
      : [randomUUID(), insertUser.username, insertUser.passwordHash || "", insertUser.role];

    const { rows } = await pool.query<DbUserRow>(query, params);
    return mapUser(rows[0]);
  }

  async updateUser(id: string, insertUser: UpdateUser & { passwordHash?: string }): Promise<User | undefined> {
    await this.waitForReady();
    const dbId = this.convertId("users", id);
    
    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 1;
    
    if (insertUser.username) {
      updates.push(`username = $${paramCount++}`);
      values.push(insertUser.username);
    }
    if (insertUser.passwordHash) {
      updates.push(`password_hash = $${paramCount++}`);
      values.push(insertUser.passwordHash);
    }
    if (insertUser.role) {
      updates.push(`role = $${paramCount++}`);
      values.push(insertUser.role);
    }
    
    if (updates.length === 0) {
      return this.getUserById(id);
    }
    
    values.push(dbId);
    
    const { rows } = await pool.query<DbUserRow>(
      `UPDATE users
       SET ${updates.join(", ")}
       WHERE id = $${paramCount}
       RETURNING id, username, password_hash, role, created_at`,
      values
    );
    
    return rows[0] ? mapUser(rows[0]) : undefined;
  }

  async deleteUser(id: string): Promise<boolean> {
    await this.waitForReady();
    const dbId = this.convertId("users", id);
    const result = await pool.query("DELETE FROM users WHERE id = $1", [dbId]);
    return (result.rowCount ?? 0) > 0;
  }
}

export const storage = new PostgresStorage();
