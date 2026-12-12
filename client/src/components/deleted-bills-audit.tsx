import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, ShieldAlert, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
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
import type { DeletedBillSummary } from "@shared/schema";

type StatusFilter = "all" | DeletedBillSummary["paymentStatus"];

// Rows are rendered in pages; the summary cards above always cover every matching bill.
const PAGE_SIZE = 50;

const formatRupees = (value: number) => `₹${value.toLocaleString()}`;

const formatDate = (value: string, pattern: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : format(date, pattern);
};

const statusBadge = (status: DeletedBillSummary["paymentStatus"]) => {
  if (status === "Paid") return <Badge>Full payment</Badge>;
  if (status === "Partial") return <Badge variant="secondary">Partial / Pending</Badge>;
  return <Badge variant="destructive">Unpaid / Pending</Badge>;
};

export function DeletedBillsAudit() {
  const [expanded, setExpanded] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Loaded only when the audit is opened. It sits at the bottom of Reports and is rarely
  // needed, so it must not add a request to every visit to that page.
  const { data, isLoading, isError } = useQuery<DeletedBillSummary[]>({
    queryKey: ["/api/bills-deleted"],
    enabled: expanded,
  });

  const { visible, totalBilled, totalPaid, totalPending, paidCount } = useMemo(() => {
    const deletedBills = Array.isArray(data) ? data : [];
    const matching = deletedBills.filter(
      (b) => statusFilter === "all" || b.paymentStatus === statusFilter
    );
    return {
      visible: matching,
      totalBilled: matching.reduce((sum, b) => sum + b.finalAmount, 0),
      totalPaid: matching.reduce((sum, b) => sum + b.amountPaid, 0),
      totalPending: matching.reduce((sum, b) => sum + b.pendingAmount, 0),
      paidCount: matching.filter((b) => b.paymentStatus === "Paid").length,
    };
  }, [data, statusFilter]);
  const pendingCount = visible.length - paidCount;
  const shownRows = visible.slice(0, visibleCount);

  return (
    <Card data-testid="card-audit-deleted-bills">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldAlert className="w-5 h-5 text-destructive" />
            Audit – Deleted Bills
          </CardTitle>
          <div className="flex items-center gap-2">
            {expanded && (
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v as StatusFilter);
                  setVisibleCount(PAGE_SIZE);
                }}
              >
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
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 shrink-0"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              data-testid="button-toggle-audit"
            >
              {expanded ? (
                <>
                  <ChevronUp className="w-4 h-4" />
                  Hide
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4" />
                  Show audit
                </>
              )}
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Every deleted bill is archived with its payment status. Bills deleted before this audit log
          was introduced are not available.
        </p>
      </CardHeader>
      {expanded && (
        <CardContent className="space-y-4">
          {isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : isError ? (
            <div className="py-8 text-center text-sm text-destructive">
              Could not load the deleted bills audit.
            </div>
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
                      {shownRows.map((bill, index) => (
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
                  {visible.length > shownRows.length && (
                    <div className="flex items-center justify-center gap-3 pt-3 text-xs text-muted-foreground">
                      <span>
                        Showing {shownRows.length} of {visible.length}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                      >
                        Show more
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </CardContent>
      )}
    </Card>
  );
}
