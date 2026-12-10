import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ShieldAlert, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DeletedBill } from "@shared/schema";

type StatusFilter = "all" | DeletedBill["paymentStatus"];

const formatRupees = (value: number) => `₹${value.toLocaleString()}`;

const formatDate = (value: string, pattern: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : format(date, pattern);
};

const statusBadge = (status: DeletedBill["paymentStatus"]) => {
  if (status === "Paid") return <Badge>Full payment</Badge>;
  if (status === "Partial") return <Badge variant="secondary">Partial / Pending</Badge>;
  return <Badge variant="destructive">Unpaid / Pending</Badge>;
};

export function DeletedBillsAudit() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const { data, isLoading } = useQuery<DeletedBill[]>({
    queryKey: ["/api/bills-deleted"],
  });
  const deletedBills = Array.isArray(data) ? data : [];
  const visible = deletedBills.filter(
    (b) => statusFilter === "all" || b.paymentStatus === statusFilter
  );

  const totalBilled = visible.reduce((sum, b) => sum + b.finalAmount, 0);
  const totalPaid = visible.reduce((sum, b) => sum + b.amountPaid, 0);
  const totalPending = visible.reduce((sum, b) => sum + b.pendingAmount, 0);
  const paidCount = visible.filter((b) => b.paymentStatus === "Paid").length;
  const pendingCount = visible.length - paidCount;

  return (
    <Card data-testid="card-audit-deleted-bills">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldAlert className="w-5 h-5 text-destructive" />
            Audit – Deleted Bills
          </CardTitle>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
            <SelectTrigger className="w-full sm:w-[220px]" data-testid="select-audit-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All deleted bills</SelectItem>
              <SelectItem value="Paid">Full payment</SelectItem>
              <SelectItem value="Partial">Partial payment</SelectItem>
              <SelectItem value="Pending">Unpaid</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground">
          Every deleted bill is archived with its payment status. Bills deleted before this audit log
          was introduced are not available.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Deleted bills</div>
                <div className="text-xl font-bold" data-testid="text-audit-count">{visible.length}</div>
                <div className="text-[11px] text-muted-foreground">
                  {paidCount} fully paid · {pendingCount} with pending
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Billed value</div>
                <div className="text-xl font-bold">{formatRupees(totalBilled)}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Payment received</div>
                <div className="text-xl font-bold text-primary">{formatRupees(totalPaid)}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Pending payment</div>
                <div className="text-xl font-bold text-destructive">{formatRupees(totalPending)}</div>
              </div>
            </div>

            {visible.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
                <Trash2 className="w-6 h-6" />
                No deleted bills recorded
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Deleted on</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Bill date</TableHead>
                      <TableHead className="text-right">Bill amount</TableHead>
                      <TableHead className="text-right">Paid</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                      <TableHead>Payment status</TableHead>
                      <TableHead>Deleted by</TableHead>
                      <TableHead>Reason</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((bill, index) => (
                      <TableRow key={`${bill.id}-${index}`}>
                        <TableCell className="whitespace-nowrap">
                          {formatDate(bill.deletedAt, "dd MMM yyyy, hh:mm a")}
                        </TableCell>
                        <TableCell className="font-medium">{bill.patientName}</TableCell>
                        <TableCell className="whitespace-nowrap">{formatDate(bill.date, "dd MMM yyyy")}</TableCell>
                        <TableCell className="text-right">{formatRupees(bill.finalAmount)}</TableCell>
                        <TableCell className="text-right">{formatRupees(bill.amountPaid)}</TableCell>
                        <TableCell className="text-right text-destructive">
                          {formatRupees(bill.pendingAmount)}
                        </TableCell>
                        <TableCell>{statusBadge(bill.paymentStatus)}</TableCell>
                        <TableCell>{bill.deletedBy}</TableCell>
                        <TableCell>{bill.deleteReason}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
