
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    Calendar as CalendarIcon,
    Plus,
    Search,
    Edit2,
    Trash2,
    CheckCircle2,
    Circle,
    AlertCircle,
    MessageCircle
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form";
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
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import type { Appointment, Patient } from "@shared/schema";
import { extractPaginatedData } from "@/lib/utils";
import { insertAppointmentSchema } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { differenceInCalendarDays, format } from "date-fns";
import { z } from "zod";

const appointmentFormSchema = insertAppointmentSchema;
type AppointmentForm = z.infer<typeof appointmentFormSchema>;

// "14:30" -> "2:30 PM"
function formatTime12h(time: string) {
    const [hours, minutes] = time.split(":");
    const hour = parseInt(hours, 10);
    if (Number.isNaN(hour) || !minutes) return time;
    return `${hour % 12 || 12}:${minutes} ${hour >= 12 ? "PM" : "AM"}`;
}

const byDateTime = (a: Appointment, b: Appointment) =>
    a.date.localeCompare(b.date) || a.time.localeCompare(b.time);

export default function AppointmentMaster() {
    const { toast } = useToast();
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState("");
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
    const [deletingAppointment, setDeletingAppointment] = useState<Appointment | null>(null);

    const { data: appointmentsResponse, isLoading } = useQuery({
        queryKey: ["/api/appointments"],
    });
    // Since api returns array directly based on my implementation
    const appointments = Array.isArray(appointmentsResponse) ? appointmentsResponse : [];

    const { data: patientsResponse, isLoading: patientsLoading } = useQuery({
        queryKey: ["/api/patients"],
    });
    const patients = extractPaginatedData<Patient>(patientsResponse);

    const form = useForm<AppointmentForm>({
        resolver: zodResolver(appointmentFormSchema),
        defaultValues: {
            patientId: "",
            date: format(new Date(), "yyyy-MM-dd"),
            time: "09:00",
            reason: "",
            status: "Scheduled",
        },
    });

    const createMutation = useMutation({
        mutationFn: async (data: AppointmentForm) => {
            return await apiRequest("POST", "/api/appointments", data);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/appointments"] });
            toast({
                title: "Appointment Scheduled",
                description: "New appointment has been successfully created.",
            });
            closeDialog();
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to Schedule",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    const updateMutation = useMutation({
        mutationFn: async ({ id, data }: { id: string; data: AppointmentForm }) => {
            return await apiRequest("PATCH", `/api/appointments/${id}`, data);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/appointments"] });
            toast({
                title: "Appointment Updated",
                description: "Appointment details have been updated.",
            });
            closeDialog();
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to Update",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            return await apiRequest("DELETE", `/api/appointments/${id}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/appointments"] });
            toast({
                title: "Appointment Cancelled",
                description: "Appointment has been removed.",
            });
            setDeletingAppointment(null);
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to Delete",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    // Tick / untick a patient's arrival without opening the edit form
    const arrivalMutation = useMutation({
        mutationFn: async ({ appt, status }: { appt: Appointment; status: "Scheduled" | "Completed" }) => {
            return await apiRequest("PATCH", `/api/appointments/${appt.id}`, {
                patientId: appt.patientId,
                date: appt.date,
                time: appt.time,
                reason: appt.reason,
                status,
            });
        },
        onSuccess: (_, { appt, status }) => {
            queryClient.invalidateQueries({ queryKey: ["/api/appointments"] });
            toast({
                title: status === "Completed" ? "Marked as Came" : "Arrival Undone",
                description: status === "Completed"
                    ? `${appt.patientName || "Patient"} has been marked as visited.`
                    : `${appt.patientName || "Patient"} is back to scheduled.`,
            });
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to Update",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    const toggleArrived = (appt: Appointment) => {
        arrivalMutation.mutate({
            appt,
            status: appt.status === "Completed" ? "Scheduled" : "Completed",
        });
    };

    const closeDialog = () => {
        setIsDialogOpen(false);
        setEditingAppointment(null);
        form.reset({
            patientId: "",
            date: format(new Date(), "yyyy-MM-dd"),
            time: "09:00",
            reason: "",
            status: "Scheduled",
        });
    };

    const openEditDialog = (appointment: Appointment) => {
        setEditingAppointment(appointment);
        form.reset({
            patientId: appointment.patientId,
            date: appointment.date,
            time: appointment.time,
            reason: appointment.reason,
            status: appointment.status as "Scheduled" | "Completed" | "Cancelled",
        });
        setIsDialogOpen(true);
    };

    const onSubmit = (data: AppointmentForm) => {
        // If we're creating a new appointment, valid patient is required
        if (!editingAppointment && !patients.find(p => p.id === data.patientId)) {
            toast({
                title: "Invalid Patient",
                description: "Please select a valid patient from the list.",
                variant: "destructive",
            });
            return;
        }

        if (editingAppointment) {
            updateMutation.mutate({ id: editingAppointment.id, data });
        } else {
            createMutation.mutate(data);
        }
    };

    const filteredAppointments = appointments.filter((appt: Appointment) => {
        const patientName = appt.patientName || patients.find(p => p.id === appt.patientId)?.name || "";
        return (
            patientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
            appt.reason.toLowerCase().includes(searchQuery.toLowerCase())
        );
    });

    // Dates are "yyyy-MM-dd", so string comparison matches calendar order in the clinic's local time.
    // A past appointment still "Scheduled" was never ticked, so the patient is due for follow-up.
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const upcomingAppointments = filteredAppointments.filter(a => a.date >= todayStr).sort(byDateTime);
    const dueAppointments = filteredAppointments
        .filter(a => a.date < todayStr && a.status === "Scheduled")
        .sort((a, b) => byDateTime(b, a));
    const pastAppointments = filteredAppointments
        .filter(a => a.date < todayStr && a.status !== "Scheduled")
        .sort((a, b) => byDateTime(b, a));

    const todayAppointments = appointments.filter(a => a.date === todayStr).sort(byDateTime);
    const todayActive = todayAppointments.filter(a => a.status !== "Cancelled");
    const cameToday = todayActive.filter(a => a.status === "Completed").length;

    const sendWhatsApp = (appt: Appointment) => {
        const patient = patients.find(p => p.id === appt.patientId);
        if (!patient) {
            toast({
                title: "Error",
                description: "Patient details not found",
                variant: "destructive"
            });
            return;
        }

        // Format: Your appointment has been confirmed for 23 December 2025 at 04:00 PM at Primecare Skin & Health. Please arrive 10 minutes early. We look forward to seeing you!
        const dateStr = format(new Date(appt.date), "d MMMM yyyy");
        const timeStr = formatTime12h(appt.time);

        const message = `Hello ${patient.name},

Your appointment has been confirmed for ${dateStr} at ${timeStr} at Primecare Skin & Health.
Please arrive 10 minutes early. We look forward to seeing you!

Warm regards,
Primecare Skin & Health`;
        const encodedMessage = encodeURIComponent(message);
        let phone = patient.phone.replace(/\D/g, '');
        if (phone.length === 10) {
            phone = '91' + phone;
        }
        const whatsappUrl = `https://wa.me/${phone}?text=${encodedMessage}`;

        window.open(whatsappUrl, '_blank');
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case "Scheduled":
                return <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-200">Scheduled</Badge>;
            case "Completed":
                return <Badge className="bg-green-100 text-green-800 hover:bg-green-200">Completed</Badge>;
            case "Cancelled":
                return <Badge className="bg-red-100 text-red-800 hover:bg-red-200">Cancelled</Badge>;
            default:
                return <Badge variant="outline">{status}</Badge>;
        }
    };

    return (
        <div className="p-6 max-w-[1600px] mx-auto space-y-6">
            <div className="flex flex-col gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">
                    Appointments
                </h1>
                <p className="text-muted-foreground">
                    Tick patients as they arrive and follow up on missed appointments
                </p>
            </div>

            {/* Today's appointments: tick each patient when they come */}
            <Card className="border-l-4 border-l-primary shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <CardTitle className="text-lg font-medium flex flex-wrap items-center gap-x-2 gap-y-1">
                            <CalendarIcon className="w-5 h-5 text-primary" />
                            Today's Appointments
                            <span className="text-sm font-normal text-muted-foreground">
                                {format(new Date(), "EEEE, dd MMM yyyy")}
                            </span>
                        </CardTitle>
                        {todayActive.length > 0 && (
                            <Badge
                                variant="outline"
                                className={`self-start sm:self-auto ${cameToday === todayActive.length ? "border-green-600 text-green-700" : ""}`}
                                data-testid="badge-today-progress"
                            >
                                {cameToday} of {todayActive.length} came
                            </Badge>
                        )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Tick the patient when they arrive. Anyone not ticked by the end of the day moves to Due.
                    </p>
                </CardHeader>
                <CardContent>
                    {todayAppointments.length === 0 ? (
                        <div className="text-center py-6 text-muted-foreground border border-dashed rounded-lg">
                            No appointments scheduled for today.
                        </div>
                    ) : (
                        <div className="border rounded-lg divide-y">
                            {todayAppointments.map((appt) => {
                                const came = appt.status === "Completed";
                                const cancelled = appt.status === "Cancelled";
                                const name = appt.patientName || patients.find(p => p.id === appt.patientId)?.name || "Unknown Patient";
                                return (
                                    <div
                                        key={appt.id}
                                        className={`flex items-center gap-3 p-3 transition-colors ${came ? "bg-green-50/70 dark:bg-green-950/20" : ""}`}
                                        data-testid={`row-today-appointment-${appt.id}`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => toggleArrived(appt)}
                                            disabled={cancelled || arrivalMutation.isPending}
                                            aria-pressed={came}
                                            aria-label={came ? `Undo arrival for ${name}` : `Mark ${name} as came`}
                                            title={cancelled ? "Appointment cancelled" : came ? "Patient came (tap to undo)" : "Tick when patient arrives"}
                                            className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
                                            data-testid={`button-tick-appointment-${appt.id}`}
                                        >
                                            {came ? (
                                                <CheckCircle2 className="h-8 w-8 text-green-600" />
                                            ) : (
                                                <Circle className="h-8 w-8 text-muted-foreground hover:text-green-600" />
                                            )}
                                        </button>
                                        <div className="min-w-0 flex-1">
                                            <div className={`font-medium truncate ${cancelled ? "line-through text-muted-foreground" : ""}`}>
                                                {name}
                                            </div>
                                            <div className="text-sm text-muted-foreground truncate" title={appt.reason}>
                                                {formatTime12h(appt.time)}{appt.reason ? ` · ${appt.reason}` : ""}
                                            </div>
                                        </div>
                                        {/* The tick already shows status on phones, so give the name the room */}
                                        <span className="hidden sm:block">{getStatusBadge(appt.status)}</span>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="shrink-0 text-green-600 hover:text-green-700 hover:bg-green-50"
                                            title="Send WhatsApp Message"
                                            onClick={() => sendWhatsApp(appt)}
                                        >
                                            <MessageCircle className="w-4 h-4" />
                                        </Button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <CardTitle className="flex items-center gap-2 text-lg">
                            <CalendarIcon className="w-5 h-5 text-primary" />
                            All Appointments
                        </CardTitle>
                        <div className="flex items-center gap-3">
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                <Input
                                    type="search"
                                    placeholder="Search patient or reason..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-9"
                                />
                            </div>
                            <Dialog open={isDialogOpen} onOpenChange={(open) => !open && closeDialog()}>
                                <DialogTrigger asChild>
                                    <Button onClick={() => setIsDialogOpen(true)}>
                                        <Plus className="w-4 h-4 mr-2" />
                                        New Appointment
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>
                                            {editingAppointment ? "Edit Appointment" : "Schedule New Appointment"}
                                        </DialogTitle>
                                    </DialogHeader>
                                    <Form {...form}>
                                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">

                                            <FormField
                                                control={form.control}
                                                name="patientId"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Patient</FormLabel>
                                                        <Select
                                                            onValueChange={field.onChange}
                                                            defaultValue={field.value}
                                                            disabled={!!editingAppointment} // Disable changing patient on edit
                                                        >
                                                            <FormControl>
                                                                <SelectTrigger>
                                                                    <SelectValue placeholder={patientsLoading ? "Loading..." : "Select Patient"} />
                                                                </SelectTrigger>
                                                            </FormControl>
                                                            <SelectContent>
                                                                {patients.map((patient) => (
                                                                    <SelectItem key={patient.id} value={patient.id}>
                                                                        {patient.name} ({patient.phone})
                                                                    </SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />

                                            <FormField
                                                control={form.control}
                                                name="reason"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Reason for Visit</FormLabel>
                                                        <FormControl>
                                                            <Input
                                                                placeholder="e.g. Regular Checkup, Follow-up"
                                                                {...field}
                                                            />
                                                        </FormControl>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />

                                            <FormField
                                                control={form.control}
                                                name="date"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Date</FormLabel>
                                                        <FormControl>
                                                            <Input
                                                                type="date"
                                                                {...field}
                                                            />
                                                        </FormControl>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />

                                            <FormField
                                                control={form.control}
                                                name="time"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Time</FormLabel>
                                                        <FormControl>
                                                            <Input
                                                                type="time"
                                                                {...field}
                                                            />
                                                        </FormControl>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />

                                            <FormField
                                                control={form.control}
                                                name="status"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Status</FormLabel>
                                                        <Select
                                                            onValueChange={field.onChange}
                                                            defaultValue={field.value}
                                                        >
                                                            <FormControl>
                                                                <SelectTrigger>
                                                                    <SelectValue placeholder="Select status" />
                                                                </SelectTrigger>
                                                            </FormControl>
                                                            <SelectContent>
                                                                <SelectItem value="Scheduled">Scheduled</SelectItem>
                                                                <SelectItem value="Completed">Completed</SelectItem>
                                                                <SelectItem value="Cancelled">Cancelled</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />

                                            <div className="flex justify-end gap-3 pt-2">
                                                <Button type="button" variant="outline" onClick={closeDialog}>
                                                    Cancel
                                                </Button>
                                                <Button
                                                    type="submit"
                                                    disabled={createMutation.isPending || updateMutation.isPending}
                                                >
                                                    {createMutation.isPending || updateMutation.isPending
                                                        ? "Saving..."
                                                        : editingAppointment
                                                            ? "Update"
                                                            : "Schedule"}
                                                </Button>
                                            </div>
                                        </form>
                                    </Form>
                                </DialogContent>
                            </Dialog>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="space-y-3">
                            {[1, 2, 3].map((i) => (
                                <Skeleton key={i} className="h-12 w-full" />
                            ))}
                        </div>
                    ) : (
                        <Tabs defaultValue="upcoming" className="w-full">
                            <TabsList className="mb-4">
                                <TabsTrigger value="upcoming">Upcoming ({upcomingAppointments.length})</TabsTrigger>
                                <TabsTrigger value="due" className="gap-1.5" data-testid="tab-due-appointments">
                                    Due
                                    <span className={`rounded-full px-1.5 text-xs ${dueAppointments.length > 0 ? "bg-amber-500 text-white" : ""}`}>
                                        {dueAppointments.length}
                                    </span>
                                </TabsTrigger>
                                <TabsTrigger value="history">History ({pastAppointments.length})</TabsTrigger>
                            </TabsList>

                            <TabsContent value="upcoming">
                                {upcomingAppointments.length === 0 ? (
                                    <div className="text-center py-12">
                                        <CalendarIcon className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                                        <h3 className="text-lg font-medium mb-1">No upcoming appointments</h3>
                                        <p className="text-muted-foreground text-sm">
                                            Schedule a new appointment to get started
                                        </p>
                                    </div>
                                ) : (
                                    <AppointmentsTable
                                        appointments={upcomingAppointments}
                                        getStatusBadge={getStatusBadge}
                                        onEdit={openEditDialog}
                                        onDelete={setDeletingAppointment}
                                        onWhatsApp={sendWhatsApp}
                                    />
                                )}
                            </TabsContent>

                            <TabsContent value="due">
                                {dueAppointments.length === 0 ? (
                                    <div className="text-center py-12">
                                        <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto mb-4" />
                                        <h3 className="text-lg font-medium mb-1">No due appointments</h3>
                                        <p className="text-muted-foreground text-sm">
                                            Every past appointment has been ticked or closed
                                        </p>
                                    </div>
                                ) : (
                                    <>
                                        <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                            <span>
                                                These patients were not ticked on their appointment day. Tick them if they came,
                                                edit to reschedule, or send a WhatsApp reminder.
                                            </span>
                                        </div>
                                        <AppointmentsTable
                                            appointments={dueAppointments}
                                            getStatusBadge={getStatusBadge}
                                            onEdit={openEditDialog}
                                            onDelete={setDeletingAppointment}
                                            onWhatsApp={sendWhatsApp}
                                            onMarkCame={toggleArrived}
                                            isMarking={arrivalMutation.isPending}
                                            showOverdue
                                        />
                                    </>
                                )}
                            </TabsContent>

                            <TabsContent value="history">
                                {pastAppointments.length === 0 ? (
                                    <div className="text-center py-12">
                                        <CalendarIcon className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                                        <h3 className="text-lg font-medium mb-1">No past appointments</h3>
                                    </div>
                                ) : (
                                    <AppointmentsTable
                                        appointments={pastAppointments}
                                        getStatusBadge={getStatusBadge}
                                        onEdit={openEditDialog}
                                        onDelete={setDeletingAppointment}
                                        onWhatsApp={sendWhatsApp}
                                    />
                                )}
                            </TabsContent>
                        </Tabs>
                    )}
                </CardContent>
            </Card>

            <AlertDialog open={!!deletingAppointment} onOpenChange={() => setDeletingAppointment(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Cancel Appointment</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to cancel this appointment for {deletingAppointment?.patientName}? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Close</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-destructive text-destructive-foreground"
                            onClick={() => deletingAppointment && deleteMutation.mutate(deletingAppointment.id)}
                        >
                            {deleteMutation.isPending ? "Cancelling..." : "Confirm Cancel"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div >
    );
}

interface AppointmentsTableProps {
    appointments: Appointment[];
    getStatusBadge: (status: string) => JSX.Element;
    onEdit: (appt: Appointment) => void;
    onDelete: (appt: Appointment) => void;
    onWhatsApp: (appt: Appointment) => void;
    onMarkCame?: (appt: Appointment) => void;
    isMarking?: boolean;
    showOverdue?: boolean;
}

function AppointmentsTable({
    appointments,
    getStatusBadge,
    onEdit,
    onDelete,
    onWhatsApp,
    onMarkCame,
    isMarking,
    showOverdue,
}: AppointmentsTableProps) {
    return (
        <div className="border rounded-lg overflow-hidden">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Date & Time</TableHead>
                        <TableHead>Patient</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {appointments.map((appt) => {
                        const daysOverdue = differenceInCalendarDays(new Date(), new Date(`${appt.date}T00:00:00`));
                        return (
                        <TableRow key={appt.id} data-testid={`row-appointment-${appt.id}`}>
                            <TableCell className="font-medium">
                                <div className="flex flex-col">
                                    <span>{format(new Date(`${appt.date}T00:00:00`), "dd MMM yyyy")}</span>
                                    <span className="text-xs text-muted-foreground">{formatTime12h(appt.time)}</span>
                                    {showOverdue && (
                                        <span className="text-xs font-normal text-amber-700 dark:text-amber-400">
                                            {daysOverdue === 1 ? "Yesterday" : `${daysOverdue} days ago`}
                                        </span>
                                    )}
                                </div>
                            </TableCell>
                            <TableCell>
                                <div className="font-medium">
                                    {appt.patientName || "Unknown Patient"}
                                </div>
                            </TableCell>
                            <TableCell>{appt.reason}</TableCell>
                            <TableCell>
                                {showOverdue ? (
                                    <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-200">Due</Badge>
                                ) : (
                                    getStatusBadge(appt.status)
                                )}
                            </TableCell>
                            <TableCell className="text-right">
                                <div className="flex justify-end gap-1">
                                    {onMarkCame && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="text-green-700 border-green-200 hover:bg-green-50 hover:text-green-800"
                                            disabled={isMarking}
                                            onClick={() => onMarkCame(appt)}
                                            data-testid={`button-mark-came-${appt.id}`}
                                        >
                                            <CheckCircle2 className="w-4 h-4 mr-1" />
                                            Came
                                        </Button>
                                    )}
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="text-green-600 hover:text-green-700 hover:bg-green-50"
                                        title="Send WhatsApp Message"
                                        onClick={() => onWhatsApp(appt)}
                                    >
                                        <MessageCircle className="w-4 h-4" />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        title={showOverdue ? "Reschedule" : "Edit"}
                                        onClick={() => onEdit(appt)}
                                    >
                                        <Edit2 className="w-4 h-4" />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="text-destructive"
                                        title="Cancel appointment"
                                        onClick={() => onDelete(appt)}
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </Button>
                                </div>
                            </TableCell>
                        </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </div>
    );
}
