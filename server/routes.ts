import { raw, type Express } from "express";
import { createServer, type Server } from "http";
import { randomUUID } from "crypto";
import { storage } from "./storage";
import {
  insertPatientSchema,
  insertVisitSchema,
  insertMedicineSchema,
  insertTreatmentSchema,
  insertBillSchema,
  insertExpenseSchema,
  paymentAdjustmentSchema,
  insertAppointmentSchema,
  paginationSchema,
  insertLeadSchema,
  updateLeadSchema,
  insertUserSchema,
  updateUserSchema,
  patientPhotoUploadSchema,
} from "@shared/schema";
import { hash } from "bcrypt";
import { z } from "zod";
import {
  deletePhotoObjects,
  getPhotoObject,
  isPhotoStorageConfigured,
  uploadPhotoObject,
} from "./photo-storage";

import { ensureAuthenticated } from "./auth";

const MAX_PATIENT_PHOTO_SIZE_BYTES = 8 * 1024 * 1024;
const patientPhotoBodyParser = raw({ type: () => true, limit: MAX_PATIENT_PHOTO_SIZE_BYTES });

const patientPhotoExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function detectImageMimeType(body: Buffer): string | undefined {
  if (body.length >= 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    body.length >= 8 &&
    body.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }

  if (
    body.length >= 12 &&
    body.subarray(0, 4).toString("ascii") === "RIFF" &&
    body.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return undefined;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Protect all API routes registered below
  // Note: /api/login and /api/logout are registered in setupAuth() before this function
  app.use("/api", ensureAuthenticated);

  // Global Role-Based Access Control (RBAC) middleware
  app.use("/api", (req: any, res: any, next: any) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    // Admins can access everything
    if (req.user.role === "admin") {
      return next();
    }
    
    // Marketing users can access /api/leads endpoints and read-only GET /api/treatments
    if (
      req.user.role === "marketing" &&
      (req.originalUrl.startsWith("/api/leads") ||
        (req.method === "GET" && req.originalUrl.startsWith("/api/treatments")))
    ) {
      return next();
    }
    
    // Forbid everything else
    return res.status(403).json({ error: "Forbidden: Insufficient privileges" });
  });

  // ==================== USERS ====================
  app.get("/api/users", async (req, res) => {
    try {
      const users = await storage.getUsers();
      res.json(users);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch users" });
    }
  });

  app.post("/api/users", async (req, res) => {
    try {
      const data = insertUserSchema.parse(req.body);
      
      const existingUser = await storage.getUserByUsername(data.username);
      if (existingUser) {
        return res.status(400).json({ error: "Username already exists" });
      }

      const passwordHash = await hash(data.password, 10);
      const user = await storage.createUser({ ...data, passwordHash });
      res.json(user);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("User creation error:", error);
      res.status(500).json({ 
        error: "Failed to create user", 
        details: error instanceof Error ? error.message : String(error) 
      });
    }
  });

  app.put("/api/users/:id", async (req, res) => {
    try {
      const data = updateUserSchema.parse(req.body);
      
      let passwordHash: string | undefined;
      if (data.password) {
        passwordHash = await hash(data.password, 10);
      }

      const user = await storage.updateUser(req.params.id, { ...data, passwordHash });
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json(user);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update user" });
    }
  });

  app.delete("/api/users/:id", async (req, res) => {
    try {
      const success = await storage.deleteUser(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "User not found" });
      }
      res.status(204).end();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete user" });
    }
  });

  // ==================== PATIENTS ====================

  app.get("/api/patients", async (req, res) => {
    try {
      const { limit, offset } = paginationSchema.parse(req.query);
      const { data, total } = await storage.getPatientsPaginated(limit, offset);
      res.json({ data, total, limit, offset });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to fetch patients" });
    }
  });

  app.get("/api/patients/:id", async (req, res) => {
    try {
      const patient = await storage.getPatient(req.params.id);
      if (!patient) {
        return res.status(404).json({ error: "Patient not found" });
      }
      res.json(patient);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch patient" });
    }
  });

  app.get("/api/patients/:id/photos", async (req, res) => {
    try {
      const patient = await storage.getPatient(req.params.id);
      if (!patient) {
        return res.status(404).json({ error: "Patient not found" });
      }

      const photos = await storage.getPatientPhotos(req.params.id);
      res.json(
        photos.map(({ storageKey: _storageKey, fileName: _fileName, ...photo }) => ({
          ...photo,
          url: `/api/patient-photos/${photo.id}/file`,
        })),
      );
    } catch (error) {
      console.error("Patient photo list error:", error);
      res.status(500).json({ error: "Failed to fetch patient photos" });
    }
  });

  app.post(
    "/api/patients/:id/photos",
    patientPhotoBodyParser,
    async (req, res) => {
      try {
        if (!isPhotoStorageConfigured()) {
          return res.status(503).json({ error: "Photo storage is not configured" });
        }

        const patient = await storage.getPatient(req.params.id);
        if (!patient) {
          return res.status(404).json({ error: "Patient not found" });
        }

        const { capturedAt } = patientPhotoUploadSchema.parse({
          capturedAt: req.header("x-photo-date"),
        });
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: "An image file is required" });
        }

        const declaredMimeType = (req.header("content-type") || "").split(";")[0].toLowerCase();
        const detectedMimeType = detectImageMimeType(req.body);
        if (!detectedMimeType || !patientPhotoExtensions[detectedMimeType]) {
          return res.status(415).json({ error: "Only JPEG, PNG, and WebP images are supported" });
        }
        if (declaredMimeType !== detectedMimeType) {
          return res.status(415).json({ error: "The uploaded file does not match its image type" });
        }

        const extension = patientPhotoExtensions[detectedMimeType];
        const storageKey = `patient-photos/${patient.id}/${randomUUID()}.${extension}`;
        await uploadPhotoObject(storageKey, req.body, detectedMimeType);

        try {
          const photo = await storage.createPatientPhoto({
            patientId: patient.id,
            storageKey,
            fileName: `photo-${capturedAt}.${extension}`,
            mimeType: detectedMimeType,
            sizeBytes: req.body.length,
            capturedAt,
          });
          const { storageKey: _storageKey, fileName: _fileName, ...publicPhoto } = photo;
          res.status(201).json({
            ...publicPhoto,
            url: `/api/patient-photos/${photo.id}/file`,
          });
        } catch (error) {
          await deletePhotoObjects([storageKey]).catch((cleanupError) => {
            console.error("Failed to clean up uploaded patient photo:", cleanupError);
          });
          throw error;
        }
      } catch (error) {
        if (error instanceof z.ZodError) {
          return res.status(400).json({ error: error.errors });
        }
        console.error("Patient photo upload error:", error);
        res.status(500).json({ error: "Failed to upload patient photo" });
      }
    },
  );

  app.get("/api/patient-photos/:id/file", async (req, res) => {
    try {
      if (!isPhotoStorageConfigured()) {
        return res.status(503).json({ error: "Photo storage is not configured" });
      }

      const photo = await storage.getPatientPhoto(req.params.id);
      if (!photo) {
        return res.status(404).json({ error: "Photo not found" });
      }

      const object = await getPhotoObject(photo.storageKey);
      if (!object.Body) {
        return res.status(404).json({ error: "Photo file not found" });
      }

      const bytes = await object.Body.transformToByteArray();
      res.set({
        "Content-Type": photo.mimeType,
        "Content-Length": bytes.byteLength.toString(),
        // A photo id always points to the same image, so the browser can keep it
        // instead of re-downloading through R2 on every visit. "private" keeps it
        // out of shared/proxy caches.
        "Cache-Control": "private, max-age=604800, immutable",
        "Content-Disposition": `inline; filename="${photo.fileName}"`,
        "X-Content-Type-Options": "nosniff",
      });
      res.send(Buffer.from(bytes));
    } catch (error) {
      console.error("Patient photo download error:", error);
      res.status(500).json({ error: "Failed to load patient photo" });
    }
  });

  app.delete("/api/patient-photos/:id", async (req, res) => {
    try {
      if (!isPhotoStorageConfigured()) {
        return res.status(503).json({ error: "Photo storage is not configured" });
      }

      const photo = await storage.getPatientPhoto(req.params.id);
      if (!photo) {
        return res.status(404).json({ error: "Photo not found" });
      }

      await deletePhotoObjects([photo.storageKey]);
      await storage.deletePatientPhoto(photo.id);
      res.status(204).end();
    } catch (error) {
      console.error("Patient photo delete error:", error);
      res.status(500).json({ error: "Failed to delete patient photo" });
    }
  });

  app.post("/api/patients", async (req, res) => {
    try {
      const validated = insertPatientSchema.parse(req.body);
      const patient = await storage.createPatient(validated);
      res.status(201).json(patient);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create patient" });
    }
  });

  app.patch("/api/patients/:id", async (req, res) => {
    try {
      const validated = insertPatientSchema.parse(req.body);
      const patient = await storage.updatePatient(req.params.id, validated);
      if (!patient) {
        return res.status(404).json({ error: "Patient not found" });
      }
      // Update all related bills with the new patient name
      await storage.updatePatientBillsName(req.params.id, patient.name);
      res.json(patient);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update patient" });
    }
  });

  app.delete("/api/patients/:id", async (req, res) => {
    try {
      const photos = await storage.getPatientPhotos(req.params.id);
      if (photos.length > 0) {
        if (!isPhotoStorageConfigured()) {
          return res.status(503).json({ error: "Photo storage is not configured" });
        }
        await deletePhotoObjects(photos.map((photo) => photo.storageKey));
      }

      const deleted = await storage.deletePatient(req.params.id, (req.user as any)?.username);
      if (!deleted) {
        return res.status(404).json({ error: "Patient not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete patient" });
    }
  });

  // ==================== VISITS ====================

  app.get("/api/visits", async (req, res) => {
    try {
      const visits = await storage.getVisits();
      res.json(visits);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch visits" });
    }
  });

  app.get("/api/visits/:patientId", async (req, res) => {
    try {
      const visits = await storage.getVisitsByPatient(req.params.patientId);
      res.json(visits);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch visits" });
    }
  });

  app.post("/api/visits", async (req, res) => {
    try {
      const validated = insertVisitSchema.parse(req.body);
      const visit = await storage.createVisit(validated);
      res.status(201).json(visit);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create visit" });
    }
  });

  app.patch("/api/visits/:id", async (req, res) => {
    try {
      const validated = insertVisitSchema.parse(req.body);
      const visit = await storage.updateVisit(req.params.id, validated);
      if (!visit) {
        return res.status(404).json({ error: "Visit not found" });
      }
      res.json(visit);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update visit" });
    }
  });

  // ==================== MEDICINES ====================

  app.get("/api/medicines", async (req, res) => {
    try {
      const { limit, offset } = paginationSchema.parse(req.query);
      const { data, total } = await storage.getMedicinesPaginated(limit, offset);
      res.json({ data, total, limit, offset });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to fetch medicines" });
    }
  });

  app.get("/api/medicines/:id", async (req, res) => {
    try {
      const medicine = await storage.getMedicine(req.params.id);
      if (!medicine) {
        return res.status(404).json({ error: "Medicine not found" });
      }
      res.json(medicine);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch medicine" });
    }
  });

  app.post("/api/medicines", async (req, res) => {
    try {
      const validated = insertMedicineSchema.parse(req.body);
      const medicine = await storage.createMedicine(validated);
      res.status(201).json(medicine);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create medicine" });
    }
  });

  app.patch("/api/medicines/:id", async (req, res) => {
    try {
      const validated = insertMedicineSchema.parse(req.body);
      const medicine = await storage.updateMedicine(req.params.id, validated);
      if (!medicine) {
        return res.status(404).json({ error: "Medicine not found" });
      }
      res.json(medicine);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update medicine" });
    }
  });

  app.delete("/api/medicines/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteMedicine(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Medicine not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete medicine" });
    }
  });

  // ==================== TREATMENTS ====================

  app.get("/api/treatments", async (req, res) => {
    try {
      const { limit, offset } = paginationSchema.parse(req.query);
      try {
        const { data, total } = await storage.getTreatmentsPaginated(limit, offset);
        res.json({ data, total, limit, offset });
      } catch (paginationError) {
        // Fallback to non-paginated method
        console.error("Paginated query failed, using fallback:", paginationError);
        const allTreatments = await storage.getTreatments();
        const data = allTreatments.slice(offset, limit === undefined ? undefined : offset + limit);
        const total = allTreatments.length;
        res.json({ data, total, limit, offset });
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Treatments fetch error:", error);
      res.status(500).json({ error: "Failed to fetch treatments" });
    }
  });

  app.get("/api/treatments/:id", async (req, res) => {
    try {
      const treatment = await storage.getTreatment(req.params.id);
      if (!treatment) {
        return res.status(404).json({ error: "Treatment not found" });
      }
      res.json(treatment);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch treatment" });
    }
  });

  app.post("/api/treatments", async (req, res) => {
    try {
      const validated = insertTreatmentSchema.parse(req.body);
      const treatment = await storage.createTreatment(validated);
      res.status(201).json(treatment);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create treatment" });
    }
  });

  app.patch("/api/treatments/:id", async (req, res) => {
    try {
      const validated = insertTreatmentSchema.parse(req.body);
      const treatment = await storage.updateTreatment(req.params.id, validated);
      if (!treatment) {
        return res.status(404).json({ error: "Treatment not found" });
      }
      res.json(treatment);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update treatment" });
    }
  });

  app.delete("/api/treatments/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteTreatment(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Treatment not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete treatment" });
    }
  });

  // ==================== BILLS ====================

  app.get("/api/bills", async (req, res) => {
    try {
      const { limit, offset } = paginationSchema.parse(req.query);
      const { data, total } = await storage.getBillsPaginated(limit, offset);
      res.json({ data, total, limit, offset });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to fetch bills" });
    }
  });

  app.get("/api/bills/:id", async (req, res) => {
    try {
      const bill = await storage.getBill(req.params.id);
      if (!bill) {
        return res.status(404).json({ error: "Bill not found" });
      }
      res.json(bill);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch bill" });
    }
  });

  app.post("/api/bills", async (req, res) => {
    try {
      const validated = insertBillSchema.parse(req.body);

      // Get patient name
      const patient = await storage.getPatient(validated.patientId);
      if (!patient) {
        return res.status(400).json({ error: "Patient not found" });
      }

      const bill = await storage.createBillWithStockUpdate(validated, patient.name);

      if (validated.amountPaid > 0) {
        await storage.createPaymentLedgerEntry({
          billId: bill.id,
          patientId: bill.patientId,
          amount: validated.amountPaid,
          date: new Date().toISOString().split('T')[0],
          paymentMode: validated.paymentMode || "Cash",
        });
      }

      res.status(201).json(bill);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      if (error instanceof Error && (error.message.startsWith("Insufficient stock") || error.message.includes("not found"))) {
        return res.status(400).json({ error: error.message });
      }
      console.error("Error creating bill:", error);
      res.status(500).json({ error: "Failed to create bill", details: error instanceof Error ? error.message : String(error) });
    }
  });

  app.patch("/api/bills/:id", async (req, res) => {
    try {
      const validated = insertBillSchema.parse(req.body);

      // Get patient name
      const patient = await storage.getPatient(validated.patientId);
      if (!patient) {
        return res.status(400).json({ error: "Patient not found" });
      }

      // Get existing bill to restore medicine stock
      const existingBill = await storage.getBill(req.params.id);
      if (existingBill) {
        // Restore medicine stock from old bill
        for (const med of existingBill.medicines) {
          await storage.updateMedicineStock(med.medicineId, med.quantity);
        }
      }

      // Reduce medicine stock for new bill
      for (const med of validated.medicines) {
        await storage.updateMedicineStock(med.medicineId, -med.quantity);
      }

      const bill = await storage.updateBill(req.params.id, validated, patient.name);
      if (!bill) {
        return res.status(404).json({ error: "Bill not found" });
      }
      res.json(bill);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update bill" });
    }
  });

  app.patch("/api/bills/:id/payment", async (req, res) => {
    try {
      const { addAmount, setAmount, paymentMode } = req.body;

      // Validate incoming numeric values if present
      if (typeof addAmount !== "undefined" && typeof addAmount !== "number") {
        return res.status(400).json({ error: "Invalid addAmount" });
      }
      if (typeof setAmount !== "undefined" && typeof setAmount !== "number") {
        return res.status(400).json({ error: "Invalid setAmount" });
      }

      // Get current bill to calculate new total
      const currentBill = await storage.getBill(req.params.id);
      if (!currentBill) {
        return res.status(404).json({ error: "Bill not found" });
      }

      let newTotalPaid: number;
      let amountAdded = 0;

      // If setAmount is provided, use it as the absolute paid total (allow correcting mistakes)
      if (typeof setAmount === "number") {
        if (setAmount < 0 || setAmount > currentBill.grandTotal) {
          return res.status(400).json({ error: "setAmount must be between 0 and bill total" });
        }
        newTotalPaid = setAmount;
        amountAdded = setAmount - currentBill.amountPaid;
      } else {
        // Otherwise use additive flow (existing behavior)
        const add = typeof addAmount === "number" ? addAmount : undefined;
        if (typeof add === "undefined" || add < 0) {
          return res.status(400).json({ error: "Invalid payment amount" });
        }
        newTotalPaid = currentBill.amountPaid + add;
        amountAdded = add;
        if (newTotalPaid > currentBill.grandTotal) {
          return res.status(400).json({
            error: `Cannot exceed bill amount. Remaining: ₹${(currentBill.grandTotal - currentBill.amountPaid).toFixed(2)}`
          });
        }
      }

      const bill = await storage.updateBillPayment(req.params.id, newTotalPaid);
      if (!bill) {
        return res.status(404).json({ error: "Bill not found" });
      }

      if (amountAdded > 0) {
        await storage.createPaymentLedgerEntry({
          billId: bill.id,
          patientId: bill.patientId,
          amount: amountAdded,
          date: new Date().toISOString().split('T')[0],
          paymentMode: paymentMode || "Cash",
        });
      }

      res.json(bill);
    } catch (error) {
      res.status(500).json({ error: "Failed to update payment" });
    }
  });

  // Audit trail of deleted bills (snapshot taken at deletion time)
  app.get("/api/bills-deleted", async (_req, res) => {
    try {
      res.json(await storage.getDeletedBills());
    } catch (error) {
      console.error("Fetch deleted bills error:", error);
      res.status(500).json({ error: "Failed to fetch deleted bills" });
    }
  });

  app.delete("/api/bills/:id", async (req, res) => {
    try {
      const bill = await storage.getBill(req.params.id);
      if (!bill) {
        return res.status(404).json({ error: "Bill not found" });
      }

      // Soft delete first so a repeated request can't restore stock twice
      const deleted = await storage.deleteBill(req.params.id, (req.user as any)?.username);
      if (!deleted) {
        return res.status(404).json({ error: "Bill not found" });
      }

      // Restore medicine stock for deleted bill
      const medicines = Array.isArray(bill.medicines) ? bill.medicines : [];
      for (const med of medicines) {
        if (med && med.medicineId && med.quantity) {
          await storage.updateMedicineStock(med.medicineId, med.quantity);
        }
      }

      res.status(204).send();
    } catch (error) {
      console.error("Delete bill error:", error);
      res.status(500).json({ error: "Failed to delete bill" });
    }
  });

  // ==================== EXPENSES ====================

  app.get("/api/expenses", async (req, res) => {
    try {
      const { limit, offset } = paginationSchema.parse(req.query);
      const { data, total } = await storage.getExpensesPaginated(limit, offset);
      res.json({ data, total, limit, offset });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to fetch expenses" });
    }
  });

  app.get("/api/expenses/:id", async (req, res) => {
    try {
      const expense = await storage.getExpense(req.params.id);
      if (!expense) {
        return res.status(404).json({ error: "Expense not found" });
      }
      res.json(expense);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch expense" });
    }
  });

  app.post("/api/expenses", async (req, res) => {
    try {
      const validated = insertExpenseSchema.parse(req.body);
      const expense = await storage.createExpense(validated);
      res.status(201).json(expense);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create expense" });
    }
  });

  app.patch("/api/expenses/:id", async (req, res) => {
    try {
      const validated = insertExpenseSchema.parse(req.body);
      const expense = await storage.updateExpense(req.params.id, validated);
      if (!expense) {
        return res.status(404).json({ error: "Expense not found" });
      }
      res.json(expense);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update expense" });
    }
  });

  app.delete("/api/expenses/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteExpense(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Expense not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete expense" });
    }
  });

  // ==================== APPOINTMENTS ====================

  app.get("/api/appointments", async (req, res) => {
    try {
      const appointments = await storage.getAppointments();
      res.json(appointments);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch appointments" });
    }
  });

  app.get("/api/appointments/patient/:patientId", async (req, res) => {
    try {
      const appointments = await storage.getAppointmentsByPatient(req.params.patientId);
      res.json(appointments);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch appointments" });
    }
  });

  app.get("/api/appointments/:id", async (req, res) => {
    try {
      const appointment = await storage.getAppointment(req.params.id);
      if (!appointment) {
        return res.status(404).json({ error: "Appointment not found" });
      }
      res.json(appointment);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch appointment" });
    }
  });

  app.post("/api/appointments", async (req, res) => {
    try {
      console.log("Creating appointment with body:", req.body);
      const validated = insertAppointmentSchema.parse(req.body);
      const appointment = await storage.createAppointment(validated);
      res.status(201).json(appointment);
    } catch (error) {
      if (error instanceof z.ZodError) {
        console.log("Validation error:", JSON.stringify(error.errors));
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create appointment" });
    }
  });

  app.patch("/api/appointments/:id", async (req, res) => {
    try {
      const validated = insertAppointmentSchema.parse(req.body);
      const appointment = await storage.updateAppointment(req.params.id, validated);
      if (!appointment) {
        return res.status(404).json({ error: "Appointment not found" });
      }
      res.json(appointment);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update appointment" });
    }
  });

  app.delete("/api/appointments/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteAppointment(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Appointment not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete appointment" });
    }
  });

  // ==================== PAYMENT LEDGERS ====================

  app.get("/api/payment-ledgers", async (req, res) => {
    try {
      const ledgers = await storage.getPaymentLedgers();
      res.json(ledgers);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch payment ledgers" });
    }
  });

  // ==================== LEADS (CRM) ====================

  app.get("/api/leads", async (req, res) => {
    try {
      const { limit, offset } = paginationSchema.parse(req.query);
      const { data, total } = await storage.getLeadsPaginated(limit, offset);
      res.json({ data, total, limit, offset });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to fetch leads" });
    }
  });

  app.get("/api/leads/:id", async (req, res) => {
    try {
      const lead = await storage.getLead(req.params.id);
      if (!lead) {
        return res.status(404).json({ error: "Lead not found" });
      }
      res.json(lead);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch lead" });
    }
  });

  app.post("/api/leads", async (req, res) => {
    try {
      const validated = insertLeadSchema.parse(req.body);
      const lead = await storage.createLead(validated);
      res.status(201).json(lead);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create lead" });
    }
  });

  app.patch("/api/leads/:id", async (req, res) => {
    try {
      const validated = updateLeadSchema.parse(req.body);
      const lead = await storage.updateLead(req.params.id, validated);
      if (!lead) {
        return res.status(404).json({ error: "Lead not found" });
      }
      res.json(lead);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update lead" });
    }
  });

  app.delete("/api/leads/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteLead(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Lead not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete lead" });
    }
  });

  app.post("/api/leads/:id/convert", async (req, res) => {
    try {
      const lead = await storage.getLead(req.params.id);
      if (!lead) {
        return res.status(404).json({ error: "Lead not found" });
      }
      
      if (lead.status === "converted") {
        return res.status(400).json({ error: "Lead is already converted" });
      }

      // Create Patient in DB
      const patient = await storage.createPatient({
        name: lead.name,
        phone: lead.phone || "",
        registrationDate: new Date().toISOString().split("T")[0],
      });

      // Update Lead status and reference
      const updatedLead = await storage.updateLead(lead.id, {
        name: lead.name,
        phone: lead.phone,
        status: "converted",
        source: lead.source,
        notes: lead.notes || "",
        convertedPatientId: patient.id,
      });

      res.json({ lead: updatedLead, patient });
    } catch (error) {
      console.error("Error converting lead:", error);
      res.status(500).json({ error: "Failed to convert lead" });
    }
  });

  return httpServer;
}
