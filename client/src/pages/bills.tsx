/**
 * BILL MANAGEMENT PAGE
 * 
 * Payment Tracking System:
 * Supports cumulative payments across multiple visits for the same bill.
 * 
 * Example Flow:
 * Visit 1: Create bill for ₹1000, patient pays ₹500 → Paid: ₹500, Pending: ₹500
 * Visit 2: Record payment ₹300 → Enter TOTAL ₹800 → Paid: ₹800, Pending: ₹200
 * Visit 3: Record payment ₹200 → Enter TOTAL ₹1000 → Paid: ₹1000, Pending: ₹0 ✓
 * 
 * Key: User must enter the CUMULATIVE total, not just the current visit amount.
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  Search,
  Trash2,
  Edit2,
  Plus,
  AlertCircle,
  Check,
  Printer,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  Receipt,
  Wallet,
  Clock,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Bill, Medicine, Patient, Treatment, BillMedicineItem, BillTreatmentItem } from "@shared/schema";
import { apiRequest, updateCachedBills } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { extractPaginatedData } from "@/lib/utils";
import { format, startOfMonth, endOfMonth, isWithinInterval, subMonths } from "date-fns";

type BillsTab = "recent" | "pending";
type BillSort = "date-desc" | "date-asc" | "amount-desc" | "pending-desc";

const formatINR = (value: number) =>
  `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Bills store discount inconsistently (percent on newer bills, amount on older ones),
// so derive the discount shown from the totals instead.
const discountAmount = (bill: Bill) => Math.max(0, bill.grandTotal - bill.finalAmount);

const paymentStatus = (bill: Bill) => {
  if (bill.pendingAmount <= 0) return { label: "Paid", className: "bg-green-600 text-white hover:bg-green-600" };
  if (bill.amountPaid > 0) return { label: "Partial", className: "bg-amber-500 text-white hover:bg-amber-500" };
  return { label: "Unpaid", className: "bg-destructive text-destructive-foreground hover:bg-destructive" };
};

export default function BillingManage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<BillsTab>("recent");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<BillSort>("date-desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [billToView, setBillToView] = useState<Bill | null>(null);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [selectedBillForPayment, setSelectedBillForPayment] = useState<Bill | null>(null);
  const [paymentDialogAmount, setPaymentDialogAmount] = useState("");
  const [isEditingPaidAmount, setIsEditingPaidAmount] = useState(false);
  const [editedPaidAmount, setEditedPaidAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState<"Cash" | "Online">("Cash");
  const [billToDelete, setBillToDelete] = useState<Bill | null>(null);
  const [billToEdit, setBillToEdit] = useState<Bill | null>(null);
  const [isEditBillDialogOpen, setIsEditBillDialogOpen] = useState(false);
  const [editingTreatments, setEditingTreatments] = useState<BillTreatmentItem[]>([]);
  const [editingMedicines, setEditingMedicines] = useState<BillMedicineItem[]>([]);
  const [dateFilter, setDateFilter] = useState("all");
  const [customStartDate, setCustomStartDate] = useState<string>("");
  const [customEndDate, setCustomEndDate] = useState<string>("");

  const { data: billsResponse, isLoading: billsLoading } = useQuery({
    queryKey: ["/api/bills"],
  });
  const bills = extractPaginatedData<Bill>(billsResponse);

  const { data: medicinesResponse } = useQuery({
    queryKey: ["/api/medicines"],
  });
  const medicines = extractPaginatedData<Medicine>(medicinesResponse);

  const { data: treatmentsResponse } = useQuery({
    queryKey: ["/api/treatments"],
  });
  const treatments = extractPaginatedData<Treatment>(treatmentsResponse);

  const { data: patientsResponse } = useQuery({
    queryKey: ["/api/patients"],
  });
  const patients = extractPaginatedData<Patient>(patientsResponse);
  const patientPhones = new Map(patients.map((p) => [p.id, p.phone]));

  const adjustPaymentMutation = useMutation({
    mutationFn: async ({ billId, addAmount, setAmount, paymentMode }: { billId: string; addAmount?: number; setAmount?: number; paymentMode?: string }) => {
      // send whichever param is provided (setAmount takes precedence)
      const body: Record<string, any> = {};
      if (typeof setAmount === "number") body.setAmount = setAmount;
      else if (typeof addAmount === "number") body.addAmount = addAmount;
      if (paymentMode) body.paymentMode = paymentMode;
      const res = await apiRequest("PATCH", `/api/bills/${billId}/payment`, body);
      return (await res.json()) as Bill;
    },
    onSuccess: (updated) => {
      updateCachedBills((list) => list.map((b) => (b.id === updated.id ? updated : b)));
      // The payment adds a ledger entry; refresh revenue figures next time they're shown
      queryClient.invalidateQueries({ queryKey: ["/api/payment-ledgers"] });
      toast({
        title: "Payment Updated",
        description: "Payment has been recorded successfully.",
      });
      setIsPaymentDialogOpen(false);
      setSelectedBillForPayment(null);
      setPaymentDialogAmount("");
    },
    onError: (error: Error) => {
      toast({
        title: "Payment Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateBillMutation = useMutation({
    mutationFn: async ({
      billId,
      treatments,
      medicines,
    }: {
      billId: string;
      treatments: BillTreatmentItem[];
      medicines: BillMedicineItem[];
    }) => {
      const treatmentTotal = treatments.reduce((sum, t) => sum + t.price, 0);
      const medicineTotal = medicines.reduce((sum, m) => sum + m.total, 0);
      const grandTotal = treatmentTotal + medicineTotal;

      if (!billToEdit) throw new Error("Bill not found");

      const res = await apiRequest("PATCH", `/api/bills/${billId}`, {
        patientId: billToEdit.patientId,
        date: billToEdit.date,
        treatments,
        medicines,
        treatmentTotal,
        medicineTotal,
        grandTotal,
        discount: billToEdit.discount,
        finalAmount: billToEdit.discount > 0 ? grandTotal - (grandTotal * billToEdit.discount / 100) : grandTotal,
        amountPaid: billToEdit.amountPaid,
      });
      return (await res.json()) as Bill;
    },
    onSuccess: (updated) => {
      updateCachedBills((list) => list.map((b) => (b.id === updated.id ? updated : b)));
      queryClient.invalidateQueries({ queryKey: ["/api/medicines"] });
      toast({
        title: "Bill Updated",
        description: "Bill has been updated successfully.",
      });
      setIsEditBillDialogOpen(false);
      setBillToEdit(null);
      setEditingTreatments([]);
      setEditingMedicines([]);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Update Bill",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteBillMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/bills/${id}`);
    },
    onSuccess: (_, id) => {
      updateCachedBills((list) => list.filter((b) => b.id !== id));
      queryClient.invalidateQueries({ queryKey: ["/api/medicines"] });
      // The deleted bill's payments drop out of revenue figures
      queryClient.invalidateQueries({ queryKey: ["/api/payment-ledgers"] });
      // The audit list on the Reports page is loaded on demand and cached; mark it stale
      queryClient.invalidateQueries({ queryKey: ["/api/bills-deleted"] });
      toast({
        title: "Bill Deleted",
        description: "Bill has been removed successfully.",
      });
      setBillToDelete(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Delete Bill",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const openEditBillDialog = (bill: Bill) => {
    setBillToEdit(bill);
    setEditingTreatments([...bill.treatments]);
    setEditingMedicines([...bill.medicines]);
    setIsEditBillDialogOpen(true);
  };

  const addEditingTreatment = (treatmentId: string) => {
    const treatment = treatments.find((t) => t.id === treatmentId);
    if (treatment) {
      setEditingTreatments([
        ...editingTreatments,
        {
          treatmentId: treatment.id,
          treatmentName: treatment.name,
          price: treatment.defaultPrice,
        },
      ]);
    }
  };

  const updateEditingTreatmentPrice = (index: number, price: number) => {
    const updated = [...editingTreatments];
    updated[index].price = price;
    setEditingTreatments(updated);
  };

  const removeEditingTreatment = (index: number) => {
    setEditingTreatments(editingTreatments.filter((_, i) => i !== index));
  };

  const addEditingMedicine = () => {
    setEditingMedicines([
      ...editingMedicines,
      {
        medicineId: "",
        medicineName: "",
        quantity: 1,
        unitPrice: 0,
        total: 0,
      },
    ]);
  };

  const updateEditingMedicine = (index: number, medicineId: string) => {
    const medicine = medicines.find((m) => m.id === medicineId);
    if (medicine) {
      const updated = [...editingMedicines];
      updated[index] = {
        medicineId: medicine.id,
        medicineName: medicine.name,
        quantity: 1,
        unitPrice: medicine.sellingPrice,
        total: medicine.sellingPrice,
      };
      setEditingMedicines(updated);
    }
  };

  const updateEditingMedicineQuantity = (index: number, quantity: number) => {
    const updated = [...editingMedicines];
    updated[index].quantity = quantity;
    updated[index].total = updated[index].unitPrice * quantity;
    setEditingMedicines(updated);
  };

  const updateEditingMedicinePrice = (index: number, price: number) => {
    const updated = [...editingMedicines];
    updated[index].unitPrice = price;
    updated[index].total = price * updated[index].quantity;
    setEditingMedicines(updated);
  };

  const removeEditingMedicine = (index: number) => {
    setEditingMedicines(editingMedicines.filter((_, i) => i !== index));
  };

  // Calculate date range based on filter
  const today = new Date();
  const monthStart = startOfMonth(today);
  const monthEnd = endOfMonth(today);

  let dateRangeStart = monthStart;
  let dateRangeEnd = monthEnd;

  if (dateFilter === "current-month") {
    dateRangeStart = monthStart;
    dateRangeEnd = monthEnd;
  } else if (dateFilter === "last-month") {
    const lastMonth = subMonths(today, 1);
    dateRangeStart = startOfMonth(lastMonth);
    dateRangeEnd = endOfMonth(lastMonth);
  } else if (dateFilter === "last-3-months") {
    dateRangeStart = startOfMonth(subMonths(today, 2));
    dateRangeEnd = monthEnd;
  } else if (dateFilter === "last-6-months") {
    dateRangeStart = startOfMonth(subMonths(today, 5));
    dateRangeEnd = monthEnd;
  } else if (dateFilter === "custom" && customStartDate && customEndDate) {
    dateRangeStart = new Date(customStartDate);
    dateRangeEnd = new Date(customEndDate);
  }

  // Filter bills by date range ("all" skips the date filter)
  const dateFilteredBills = dateFilter === "all"
    ? bills
    : bills.filter((b) =>
      isWithinInterval(new Date(b.date), { start: dateRangeStart, end: dateRangeEnd })
    );

  // Search by patient name, phone, treatment or medicine
  const searchTerm = search.toLowerCase().trim();
  const searchedBills = searchTerm
    ? dateFilteredBills.filter((bill) =>
      bill.patientName.toLowerCase().includes(searchTerm) ||
      (patientPhones.get(bill.patientId) ?? "").includes(searchTerm) ||
      bill.treatments.some((t) => t.treatmentName.toLowerCase().includes(searchTerm)) ||
      bill.medicines.some((m) => m.medicineName.toLowerCase().includes(searchTerm))
    )
    : dateFilteredBills;

  const pendingBills = searchedBills.filter((b) => b.pendingAmount > 0);
  const tabBills = activeTab === "pending" ? pendingBills : searchedBills;

  const sortedBills = [...tabBills].sort((a, b) => {
    switch (sortBy) {
      case "date-asc":
        return new Date(a.date).getTime() - new Date(b.date).getTime();
      case "amount-desc":
        return b.finalAmount - a.finalAmount;
      case "pending-desc":
        return b.pendingAmount - a.pendingAmount;
      default:
        return new Date(b.date).getTime() - new Date(a.date).getTime();
    }
  });

  const totalPages = Math.max(1, Math.ceil(sortedBills.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const pagedBills = sortedBills.slice(pageStart, pageStart + pageSize);

  const summary = searchedBills.reduce(
    (acc, b) => ({
      billed: acc.billed + b.finalAmount,
      collected: acc.collected + b.amountPaid,
      pending: acc.pending + b.pendingAmount,
    }),
    { billed: 0, collected: 0, pending: 0 }
  );

  const hasActiveFilters = searchTerm !== "" || dateFilter !== "all" || sortBy !== "date-desc";

  const clearFilters = () => {
    setSearch("");
    setDateFilter("all");
    setCustomStartDate("");
    setCustomEndDate("");
    setSortBy("date-desc");
    setPage(1);
  };

  const openPaymentDialog = (bill: Bill) => {
    setSelectedBillForPayment(bill);
    setPaymentDialogAmount("");
    setIsEditingPaidAmount(false);
    setEditedPaidAmount("");
    setPaymentMode("Cash");
    setIsPaymentDialogOpen(true);
  };

  const handlePrintBill = (bill: Bill) => {
    const printContent = `
      <!DOCTYPE html>
      <html>
      <head>
      <meta charset="UTF-8">
      <title>Bill - ${bill.id}</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: white; }
        .container { max-width: 800px; margin: 0 auto; padding: 20px; }
        .header { text-align: center; margin-bottom: 30px; border-bottom: 3px solid #1e40af; padding-bottom: 20px; }
        .logo { width: 80px; height: 80px; margin: 0 auto 15px; }
        .logo img { width: 100%; height: 100%; object-fit: contain; }
        .clinic-name { font-size: 28px; font-weight: bold; color: #1e40af; margin-bottom: 5px; }
        .clinic-tag { font-size: 14px; color: #666; font-style: italic; }
        .bill-info { display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 14px; }
        .bill-info-col { flex: 1; }
        .bill-info-col strong { color: #1e40af; }
        .section-title { font-size: 16px; font-weight: bold; color: #1e40af; margin-top: 20px; margin-bottom: 10px; border-bottom: 2px solid #e0e7ff; padding-bottom: 5px; }
        .patient-details { margin-bottom: 20px; font-size: 14px; }
        .patient-details p { margin-bottom: 5px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
        th { background-color: #1e40af; color: white; padding: 12px; text-align: left; font-weight: bold; }
        td { padding: 12px; border-bottom: 1px solid #e5e7eb; font-size: 14px; }
        tr:nth-child(even) { background-color: #f9fafb; }
        .text-right { text-align: right; }
        .totals { margin-top: 20px; margin-bottom: 20px; }
        .total-row { display: flex; justify-content: space-between; padding: 10px 0; font-size: 15px; }
        .total-row.grand { font-size: 18px; font-weight: bold; color: #1e40af; border-top: 2px solid #1e40af; border-bottom: 2px solid #1e40af; padding: 15px 0; margin: 15px 0; }
        .total-row.paid { color: #16a34a; }
        .total-row.pending { color: #dc2626; }
        .status-box { margin-top: 20px; padding: 15px; border-radius: 8px; text-align: center; font-size: 14px; }
        .status-settled { background-color: #dcfce7; border: 2px solid #16a34a; color: #166534; }
        .status-pending { background-color: #fee2e2; border: 2px solid #dc2626; color: #991b1b; }
        .footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 2px solid #e5e7eb; font-size: 12px; color: #666; }
        .print-date { text-align: center; font-size: 12px; color: #999; margin-top: 10px; }
        @media print {
        body { margin: 0; padding: 0; }
        .container { padding: 0; }
        .no-print { display: none; }
        }
      </style>
      </head>
      <body>
      <div class="container">
        <div class="header">
        <div class="logo">
          <img src="/logo.png" alt="Clinic Care Logo" />
        </div>
        <div class="clinic-name">CLINIC CARE</div>
        <div class="clinic-tag">Professional Healthcare Management System</div>
        </div>

        <div class="bill-info">
        <div class="bill-info-col">
          <p><strong>Bill ID:</strong> ${bill.id}</p>
          <p><strong>Date:</strong> ${format(new Date(bill.date), "dd MMM yyyy")}</p>
        </div>
        <div class="bill-info-col">
          <p><strong>Invoice Type:</strong> Medical Bill</p>
          <p><strong>Status:</strong> ${bill.pendingAmount > 0 ? "PENDING" : "SETTLED"}</p>
        </div>
        </div>

        <div class="patient-details">
        <div class="section-title">Patient Information</div>
        <p><strong>Patient Name:</strong> ${bill.patientName}</p>
        </div>

        <div class="section-title">Services Provided</div>
        <table>
        <thead>
          <tr>
          <th>Description</th>
          <th>Type</th>
          <th class="text-right">Rate</th>
          <th class="text-right">Discount</th>
          <th class="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${bill.treatments.map(t => `
          <tr>
            <td>${t.treatmentName}</td>
            <td>Treatment</td>
            <td class="text-right">₹${t.price.toFixed(2)}</td>
            <td class="text-right">-</td>
            <td class="text-right">₹${t.price.toFixed(2)}</td>
          </tr>
          `).join("")}
          ${bill.medicines.map(m => `
          <tr>
            <td>${m.medicineName}</td>
            <td>Medicine (${m.quantity}x)</td>
            <td class="text-right">₹${m.unitPrice.toFixed(2)}</td>
            <td class="text-right">
              ${(m.discount || 0) > 0
        ? `${m.discountPercent ? m.discountPercent + '%' : ''} (₹${(m.discount || 0).toFixed(2)})`
        : '-'}
            </td>
            <td class="text-right">₹${m.total.toFixed(2)}</td>
          </tr>
          `).join("")}
        </tbody>
        </table>

        <div class="totals">
        <div class="total-row">
          <span>Treatment Total:</span>
          <span>₹${bill.treatmentTotal.toFixed(2)}</span>
        </div>
        <div class="total-row">
          <span>Medicine Total:</span>
          <span>₹${bill.medicines.reduce((sum, m) => sum + m.total, 0).toFixed(2)}</span>
        </div>
        <div class="total-row">
          <span>Gross Amount:</span>
          <span>₹${bill.grandTotal.toFixed(2)}</span>
        </div>
        ${(bill.grandTotal - bill.finalAmount) > 0.01 ? `
        <div class="total-row">
          <span>Total Discount:</span>
          <span>-₹${(bill.grandTotal - bill.finalAmount).toFixed(2)}</span>
        </div>
        ` : ""}
        <div class="total-row grand">
          <span>FINAL AMOUNT:</span>
          <span>₹${bill.finalAmount.toFixed(2)}</span>
        </div>
        <div class="total-row paid">
          <span>Amount Paid:</span>
          <span>₹${bill.amountPaid.toFixed(2)}</span>
        </div>
        ${bill.pendingAmount > 0 ? `
          <div class="total-row pending">
          <span>AMOUNT PENDING:</span>
          <span>₹${bill.pendingAmount.toFixed(2)}</span>
          </div>
        ` : ""}
        </div>

        ${bill.pendingAmount === 0 ? `
        <div class="status-box status-settled">
          ✓ BILL FULLY SETTLED - Thank you for your payment
        </div>
        ` : `
        <div class="status-box status-pending">
          ⚠ PAYMENT PENDING - Amount Due: ₹${bill.pendingAmount.toFixed(2)}
        </div>
        `}

        <div class="footer">
        <p>Thank you for choosing Clinic Care</p>
        <p>For queries, please contact us during business hours</p>
        </div>

        <div class="print-date">
        Printed on: ${format(new Date(), "dd MMM yyyy HH:mm:ss")}
        </div>
      </div>

      <script>
        window.onload = function() {
        window.print();
        setTimeout(() => window.close(), 500);
        };
      </script>
      </body>
      </html>
    `;

    const printWindow = window.open("", "", "width=900,height=1000");
    if (printWindow) {
      printWindow.document.write(printContent);
      printWindow.document.close();
    }
  };

  const BillActions = ({ bill }: { bill: Bill }) => (
    <div className="flex items-center justify-end gap-1">
      <Button size="icon" variant="ghost" className="h-8 w-8" title="View details" onClick={() => setBillToView(bill)} data-testid={`button-view-bill-${bill.id}`}>
        <Eye className="w-4 h-4" />
      </Button>
      <Button size="icon" variant="ghost" className="h-8 w-8 text-blue-600" title="Print bill" onClick={() => handlePrintBill(bill)}>
        <Printer className="w-4 h-4" />
      </Button>
      {bill.pendingAmount > 0 && (
        <Button size="icon" variant="ghost" className="h-8 w-8 text-green-600" title="Record payment" onClick={() => openPaymentDialog(bill)}>
          <Wallet className="w-4 h-4" />
        </Button>
      )}
      <Button size="icon" variant="ghost" className="h-8 w-8" title="Edit bill" onClick={() => openEditBillDialog(bill)}>
        <Edit2 className="w-4 h-4" />
      </Button>
      <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" title="Delete bill" onClick={() => setBillToDelete(bill)}>
        <Trash2 className="w-4 h-4" />
      </Button>
    </div>
  );

  const summaryCards = [
    { label: "Total Bills", value: searchedBills.length.toLocaleString("en-IN"), icon: Receipt, className: "" },
    { label: "Billed Amount", value: formatINR(summary.billed), icon: Receipt, className: "" },
    { label: "Collected", value: formatINR(summary.collected), icon: Check, className: "text-green-600" },
    {
      label: `Pending (${pendingBills.length} ${pendingBills.length === 1 ? "bill" : "bills"})`,
      value: formatINR(summary.pending),
      icon: Clock,
      className: summary.pending > 0 ? "text-destructive" : "",
    },
  ];

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Bill Management</h1>
          <p className="text-muted-foreground">
            View all bills, track payments and follow up on pending balances
          </p>
        </div>
        <Button asChild>
          <Link href="/billing">
            <Plus className="w-4 h-4 mr-1" />
            New Bill
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card) => (
          <Card key={card.label}>
            <CardContent className="pt-5 pb-4">
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>{card.label}</span>
                <card.icon className="w-4 h-4" />
              </div>
              <p className={`mt-2 text-xl font-semibold tabular-nums ${card.className}`}>{card.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="pt-6 space-y-4">
          <Tabs
            value={activeTab}
            onValueChange={(value) => {
              setActiveTab(value as BillsTab);
              setPage(1);
            }}
          >
            <TabsList>
              <TabsTrigger value="recent" data-testid="tab-recent-bills">
                Recent Bills ({searchedBills.length})
              </TabsTrigger>
              <TabsTrigger value="pending" data-testid="tab-pending-bills">
                Pending Bills ({pendingBills.length})
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search patient, phone, treatment or medicine..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
                data-testid="input-search-bills"
              />
            </div>
            <Select
              value={dateFilter}
              onValueChange={(value) => {
                setDateFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full lg:w-44">
                <SelectValue placeholder="Select date range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Dates</SelectItem>
                <SelectItem value="current-month">Current Month</SelectItem>
                <SelectItem value="last-month">Last Month</SelectItem>
                <SelectItem value="last-3-months">Last 3 Months</SelectItem>
                <SelectItem value="last-6-months">Last 6 Months</SelectItem>
                <SelectItem value="custom">Custom Range</SelectItem>
              </SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={(value) => setSortBy(value as BillSort)}>
              <SelectTrigger className="w-full lg:w-48">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date-desc">Newest first</SelectItem>
                <SelectItem value="date-asc">Oldest first</SelectItem>
                <SelectItem value="amount-desc">Highest amount</SelectItem>
                <SelectItem value="pending-desc">Highest pending</SelectItem>
              </SelectContent>
            </Select>
            {hasActiveFilters && (
              <Button variant="ghost" onClick={clearFilters} className="shrink-0">
                <X className="w-4 h-4 mr-1" />
                Clear
              </Button>
            )}
          </div>

          {dateFilter === "custom" && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <Input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="sm:w-48"
              />
              <span className="text-sm text-muted-foreground">to</span>
              <Input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="sm:w-48"
              />
            </div>
          )}

          {billsLoading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : sortedBills.length === 0 ? (
            <div className="text-center py-12 border rounded-lg">
              <AlertCircle className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">
                {activeTab === "pending" ? "No pending bills" : "No bills found"}
              </p>
              {hasActiveFilters && (
                <Button variant="ghost" onClick={clearFilters} className="mt-2">Clear filters</Button>
              )}
            </div>
          ) : (
            <>
              <div className="border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="whitespace-nowrap">Date</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Treatments / Medicines</TableHead>
                      <TableHead className="text-right">Subtotal</TableHead>
                      <TableHead className="text-right">Discount</TableHead>
                      <TableHead className="text-right whitespace-nowrap">Final Amount</TableHead>
                      <TableHead className="text-right">Paid</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedBills.map((bill) => {
                      const status = paymentStatus(bill);
                      const phone = patientPhones.get(bill.patientId);
                      const treatmentNames = bill.treatments.map((t) => t.treatmentName).join(", ");
                      return (
                        <TableRow key={bill.id} data-testid={`row-bill-${bill.id}`}>
                          <TableCell className="whitespace-nowrap">
                            {format(new Date(bill.date), "dd MMM yyyy")}
                          </TableCell>
                          <TableCell>
                            <button
                              type="button"
                              className="font-medium text-left hover:underline"
                              onClick={() => setBillToView(bill)}
                            >
                              {bill.patientName}
                            </button>
                            {phone && <div className="text-xs text-muted-foreground">{phone}</div>}
                          </TableCell>
                          <TableCell className="max-w-[260px]">
                            {treatmentNames && (
                              <div className="truncate" title={treatmentNames}>{treatmentNames}</div>
                            )}
                            {bill.medicines.length > 0 && (
                              <div className="text-xs text-muted-foreground">
                                {bill.medicines.length} medicine{bill.medicines.length > 1 ? "s" : ""}
                              </div>
                            )}
                            {!treatmentNames && bill.medicines.length === 0 && (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(bill.grandTotal)}</TableCell>
                          <TableCell className="text-right tabular-nums whitespace-nowrap text-muted-foreground">
                            {discountAmount(bill) > 0 ? `-${formatINR(discountAmount(bill))}` : "—"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums whitespace-nowrap font-medium">{formatINR(bill.finalAmount)}</TableCell>
                          <TableCell className="text-right tabular-nums whitespace-nowrap text-green-600">{formatINR(bill.amountPaid)}</TableCell>
                          <TableCell className={`text-right tabular-nums whitespace-nowrap font-medium ${bill.pendingAmount > 0 ? "text-destructive" : "text-muted-foreground"}`}>
                            {formatINR(bill.pendingAmount)}
                          </TableCell>
                          <TableCell>
                            <Badge className={status.className}>{status.label}</Badge>
                          </TableCell>
                          <TableCell>
                            <BillActions bill={bill} />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm">
                <p className="text-muted-foreground">
                  Showing {pageStart + 1}–{Math.min(pageStart + pageSize, sortedBills.length)} of {sortedBills.length} bills
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Rows per page</span>
                  <Select
                    value={String(pageSize)}
                    onValueChange={(value) => {
                      setPageSize(Number(value));
                      setPage(1);
                    }}
                  >
                    <SelectTrigger className="w-20 h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="25">25</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                      <SelectItem value="100">100</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-8 w-8"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <span className="tabular-nums">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-8 w-8"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Bill Details Dialog */}
      <Dialog open={!!billToView} onOpenChange={(open) => !open && setBillToView(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bill Details</DialogTitle>
          </DialogHeader>
          {billToView && (
            <div className="space-y-5 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-base font-semibold">{billToView.patientName}</p>
                  {patientPhones.get(billToView.patientId) && (
                    <p className="text-muted-foreground">{patientPhones.get(billToView.patientId)}</p>
                  )}
                  <Link href={`/patient/${billToView.patientId}`} className="text-xs text-primary hover:underline">
                    Open patient profile
                  </Link>
                </div>
                <div className="text-right">
                  <p>{format(new Date(billToView.date), "dd MMM yyyy")}</p>
                  <p className="text-xs text-muted-foreground">Bill #{billToView.id.slice(0, 8).toUpperCase()}</p>
                  <Badge className={`mt-1 ${paymentStatus(billToView).className}`}>{paymentStatus(billToView).label}</Badge>
                </div>
              </div>

              {billToView.treatments.length > 0 && (
                <div>
                  <p className="font-medium mb-2">Treatments</p>
                  <div className="border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Treatment</TableHead>
                          <TableHead className="text-right">Price</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {billToView.treatments.map((t, i) => (
                          <TableRow key={`${t.treatmentId}-${i}`}>
                            <TableCell>{t.treatmentName}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatINR(t.price)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              {billToView.medicines.length > 0 && (
                <div>
                  <p className="font-medium mb-2">Medicines</p>
                  <div className="border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Medicine</TableHead>
                          <TableHead className="text-right">Qty</TableHead>
                          <TableHead className="text-right">Unit Price</TableHead>
                          <TableHead className="text-right">Discount</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {billToView.medicines.map((m, i) => (
                          <TableRow key={`${m.medicineId}-${i}`}>
                            <TableCell>{m.medicineName}</TableCell>
                            <TableCell className="text-right tabular-nums">{m.quantity}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatINR(m.unitPrice)}</TableCell>
                            <TableCell className="text-right tabular-nums text-muted-foreground">
                              {m.discountPercent ? `${m.discountPercent}%` : "—"}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{formatINR(m.total)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              <div className="bg-muted/50 border rounded-lg p-4 space-y-2 tabular-nums">
                <div className="flex justify-between text-muted-foreground">
                  <span>Treatments</span>
                  <span>{formatINR(billToView.treatmentTotal)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Medicines</span>
                  <span>{formatINR(billToView.medicineTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatINR(billToView.grandTotal)}</span>
                </div>
                {discountAmount(billToView) > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Discount</span>
                    <span>-{formatINR(discountAmount(billToView))}</span>
                  </div>
                )}
                <div className="flex justify-between font-semibold border-t pt-2">
                  <span>Final Amount</span>
                  <span>{formatINR(billToView.finalAmount)}</span>
                </div>
                <div className="flex justify-between text-green-600">
                  <span>Paid (all visits)</span>
                  <span>{formatINR(billToView.amountPaid)}</span>
                </div>
                <div className={`flex justify-between font-semibold ${billToView.pendingAmount > 0 ? "text-destructive" : "text-green-600"}`}>
                  <span>Pending</span>
                  <span>{formatINR(billToView.pendingAmount)}</span>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={() => handlePrintBill(billToView)}>
                  <Printer className="w-4 h-4 mr-1" />
                  Print
                </Button>
                {billToView.pendingAmount > 0 && (
                  <Button
                    onClick={() => {
                      const bill = billToView;
                      setBillToView(null);
                      openPaymentDialog(bill);
                    }}
                  >
                    <Wallet className="w-4 h-4 mr-1" />
                    Record Payment
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Payment Dialog */}
      <Dialog open={isPaymentDialogOpen} onOpenChange={(open) => {
        setIsPaymentDialogOpen(open);
        if (!open) {
          setIsEditingPaidAmount(false);
          setEditedPaidAmount("");
          setPaymentDialogAmount("");
          setPaymentMode("Cash");
          setSelectedBillForPayment(null);
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
          </DialogHeader>
          {selectedBillForPayment && (
            <div className="space-y-4">
              <div className="p-3 bg-muted/50 rounded-lg space-y-2 text-sm border">
                <div className="text-xs font-semibold text-muted-foreground mb-2">BILL SUMMARY</div>
                <div className="flex justify-between">
                  <span>Final Amount:</span>
                  <span className="font-medium">₹{selectedBillForPayment.finalAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-green-600">
                  <span>Already Paid:</span>
                  <span className="font-medium">₹{selectedBillForPayment.amountPaid.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-destructive border-t pt-2 font-semibold">
                  <span>Still Pending:</span>
                  <span>₹{selectedBillForPayment.pendingAmount.toFixed(2)}</span>
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm mb-2">
                  <input
                    type="checkbox"
                    checked={isEditingPaidAmount}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsEditingPaidAmount(checked);
                      if (checked && selectedBillForPayment) {
                        setEditedPaidAmount(selectedBillForPayment.amountPaid.toString());
                      } else {
                        setEditedPaidAmount("");
                      }
                    }}
                  />
                  <span className="font-medium">Edit Already Paid Amount (overwrite)</span>
                </label>

                {isEditingPaidAmount ? (
                  <>
                    <label className="text-sm font-medium mb-2 block">New Paid Total</label>
                    <Input
                      type="number"
                      min="0"
                      max={selectedBillForPayment?.finalAmount}
                      value={editedPaidAmount}
                      onChange={(e) => setEditedPaidAmount(e.target.value)}
                      placeholder="0"
                      className="text-lg"
                    />
                    <p className="text-xs text-muted-foreground mt-2">
                      Overwrites the cumulative paid amount for this bill. Use this to correct mistakes.
                    </p>
                  </>
                ) : (
                  <>
                    <label className="text-sm font-medium mb-2 block">
                      Add Amount
                      <span className="text-xs text-muted-foreground ml-2">(this payment)</span>
                    </label>
                    <Input
                      type="number"
                      min="0"
                      max={selectedBillForPayment?.pendingAmount}
                      value={paymentDialogAmount}
                      onChange={(e) => setPaymentDialogAmount(e.target.value)}
                      placeholder="0"
                      className="text-lg"
                    />
                    <p className="text-xs text-muted-foreground mt-2">
                      Enter only the amount being paid in this transaction. The system will add it to previous payments.
                    </p>
                  </>
                )}

                <div className="mt-4">
                  <label className="text-sm font-medium mb-2 block">Payment Mode</label>
                  <Select value={paymentMode} onValueChange={(v) => setPaymentMode(v as "Cash" | "Online")}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select payment mode" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Cash">Cash</SelectItem>
                      <SelectItem value="Online">Online</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {(paymentDialogAmount || isEditingPaidAmount) && (
                <div className="p-3 bg-blue-50 dark:bg-blue-950 rounded-lg space-y-1 text-sm border border-blue-200 dark:border-blue-800">
                  <div className="text-xs font-semibold text-blue-900 dark:text-blue-100 mb-2">AFTER THIS ACTION:</div>
                  {isEditingPaidAmount ? (
                    <>
                      <div className="flex justify-between">
                        <span>New Total Paid:</span>
                        <span className="font-medium text-green-600">₹{(parseFloat(editedPaidAmount || '0')).toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Remaining Pending:</span>
                        <span className={`font-medium ${((selectedBillForPayment?.finalAmount || 0) - (parseFloat(editedPaidAmount || '0'))) > 0 ? 'text-destructive' : 'text-green-600'}`}>
                          ₹{(((selectedBillForPayment?.finalAmount || 0) - (parseFloat(editedPaidAmount || '0')))).toFixed(2)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span>Total Paid:</span>
                        <span className="font-medium text-green-600">₹{(selectedBillForPayment.amountPaid + parseFloat(paymentDialogAmount || '0')).toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Remaining Pending:</span>
                        <span className={`font-medium ${(selectedBillForPayment.pendingAmount - parseFloat(paymentDialogAmount || '0')) > 0 ? 'text-destructive' : 'text-green-600'}`}>
                          ₹{(selectedBillForPayment.pendingAmount - parseFloat(paymentDialogAmount || '0')).toFixed(2)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="flex gap-3 justify-end">
                <Button variant="outline" onClick={() => setIsPaymentDialogOpen(false)}>
                  Cancel
                </Button>
                <Button
                  disabled={adjustPaymentMutation.isPending || (!isEditingPaidAmount && !paymentDialogAmount) || (isEditingPaidAmount && !editedPaidAmount)}
                  onClick={() => {
                    if (!selectedBillForPayment) return;

                    if (isEditingPaidAmount) {
                      const setAmount = parseFloat(editedPaidAmount) || 0;
                      if (setAmount < 0 || setAmount > selectedBillForPayment.finalAmount) {
                        toast({
                          title: "Invalid Amount",
                          description: `Please enter a value between 0 and ₹${selectedBillForPayment.finalAmount.toFixed(2)}`,
                          variant: "destructive",
                        });
                        return;
                      }
                      adjustPaymentMutation.mutate({
                        billId: selectedBillForPayment.id,
                        setAmount,
                        paymentMode,
                      });
                    } else {
                      const addAmount = parseFloat(paymentDialogAmount) || 0;
                      if (addAmount <= 0) {
                        toast({
                          title: "Invalid Amount",
                          description: "Please enter an amount greater than 0",
                          variant: "destructive",
                        });
                        return;
                      }
                      if (addAmount > selectedBillForPayment.pendingAmount) {
                        toast({
                          title: "Amount Exceeds Pending",
                          description: `Only ₹${selectedBillForPayment.pendingAmount.toFixed(2)} pending on this bill`,
                          variant: "destructive",
                        });
                        return;
                      }
                      adjustPaymentMutation.mutate({
                        billId: selectedBillForPayment.id,
                        addAmount,
                        paymentMode,
                      });
                    }
                  }}
                >
                  {adjustPaymentMutation.isPending ? "Saving..." : "Record Payment"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Bill Dialog */}
      <Dialog open={isEditBillDialogOpen} onOpenChange={setIsEditBillDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Bill</DialogTitle>
          </DialogHeader>
          {billToEdit ? (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium">Patient: {billToEdit.patientName}</p>
                <p className="text-sm text-muted-foreground">
                  Date: {format(new Date(billToEdit.date), "dd MMM yyyy")}
                </p>
              </div>

              <div className="border-t pt-4">
                <div className="flex items-center justify-between mb-3">
                  <label className="text-sm font-medium">Treatments</label>
                  <Select onValueChange={addEditingTreatment}>
                    <SelectTrigger className="w-40">
                      <SelectValue placeholder="Add treatment" />
                    </SelectTrigger>
                    <SelectContent>
                      {treatments.map((treatment) => (
                        <SelectItem key={treatment.id} value={treatment.id}>
                          {treatment.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {editingTreatments.length === 0 ? (
                  <div className="text-sm text-muted-foreground text-center py-2 bg-muted/30 rounded">
                    No treatments
                  </div>
                ) : (
                  <div className="space-y-2">
                    {editingTreatments.map((treatment, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-2 bg-muted/30 rounded"
                      >
                        <span className="text-sm font-medium">{treatment.treatmentName}</span>
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            min="0"
                            value={treatment.price}
                            onChange={(e) =>
                              updateEditingTreatmentPrice(index, parseFloat(e.target.value) || 0)
                            }
                            className="h-7 w-20 text-xs"
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-destructive"
                            onClick={() => removeEditingTreatment(index)}
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t pt-4">
                <div className="flex items-center justify-between mb-3">
                  <label className="text-sm font-medium">Medicines</label>
                  <Button variant="outline" size="sm" onClick={addEditingMedicine}>
                    <Plus className="w-3 h-3 mr-1" />
                    Add
                  </Button>
                </div>
                {editingMedicines.length === 0 ? (
                  <div className="text-sm text-muted-foreground text-center py-2 bg-muted/30 rounded">
                    No medicines
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {editingMedicines.map((med, index) => (
                      <div key={index} className="p-2 bg-muted/30 rounded space-y-2">
                        <div className="flex items-center gap-2">
                          <Select
                            value={med.medicineId}
                            onValueChange={(value) => updateEditingMedicine(index, value)}
                          >
                            <SelectTrigger className="flex-1 h-8 text-xs">
                              <SelectValue placeholder="Select" />
                            </SelectTrigger>
                            <SelectContent>
                              {medicines.map((medicine) => (
                                <SelectItem key={medicine.id} value={medicine.id}>
                                  {medicine.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-destructive"
                            onClick={() => removeEditingMedicine(index)}
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                        {med.medicineId && (
                          <div className="grid grid-cols-3 gap-1">
                            <Input
                              type="number"
                              min="1"
                              value={med.quantity}
                              onChange={(e) =>
                                updateEditingMedicineQuantity(index, parseInt(e.target.value) || 1)
                              }
                              className="h-7 text-xs"
                              placeholder="Qty"
                            />
                            <Input
                              type="number"
                              min="0"
                              value={med.unitPrice}
                              onChange={(e) =>
                                updateEditingMedicinePrice(index, parseFloat(e.target.value) || 0)
                              }
                              className="h-7 text-xs"
                              placeholder="Price"
                            />
                            <div className="h-7 flex items-center text-xs font-medium">
                              ₹{med.total.toFixed(0)}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t pt-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>Treatment Total:</span>
                  <span>₹{editingTreatments.reduce((sum, t) => sum + t.price, 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Medicine Total:</span>
                  <span>₹{editingMedicines.reduce((sum, m) => sum + m.total, 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Grand Total:</span>
                  <span>
                    ₹
                    {(
                      editingTreatments.reduce((sum, t) => sum + t.price, 0) +
                      editingMedicines.reduce((sum, m) => sum + m.total, 0)
                    ).toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setIsEditBillDialogOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={updateBillMutation.isPending}
                  onClick={() => {
                    if (billToEdit) {
                      updateBillMutation.mutate({
                        billId: billToEdit.id,
                        treatments: editingTreatments,
                        medicines: editingMedicines,
                      });
                    }
                  }}
                >
                  {updateBillMutation.isPending ? "Updating..." : "Update Bill"}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Loading...</p>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog open={!!billToDelete} onOpenChange={() => setBillToDelete(null)}>
        <AlertDialogContent>
          <div>
            <h2 className="font-semibold mb-2">Delete Bill</h2>
            <AlertDialogDescription>
              Are you sure you want to delete this bill for "{billToDelete?.patientName}"?
              This will also restore the medicine stock. This action cannot be undone.
            </AlertDialogDescription>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground"
              onClick={() => billToDelete && deleteBillMutation.mutate(billToDelete.id)}
            >
              {deleteBillMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
