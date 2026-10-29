import { useDeferredValue, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { format } from "date-fns";
import {
  ArrowLeft,
  CalendarDays,
  Camera,
  ChevronRight,
  ExternalLink,
  Phone,
  Search,
  Share2,
  Smartphone,
  UserRound,
} from "lucide-react";
import type { Patient } from "@shared/schema";
import { extractPaginatedData } from "@/lib/utils";
import { PatientPhotoGallery } from "@/components/patient-photo-gallery";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

const installSteps = [
  <>Open this page in <strong>Safari</strong> on the iPhone.</>,
  <>Tap the <strong>Share</strong> button <Share2 className="inline h-3.5 w-3.5 text-primary" /> at the bottom of Safari.</>,
  <>Scroll down and tap <strong>Add to Home Screen</strong>.</>,
];

function displayDate(date: string) {
  return format(new Date(`${date}T00:00:00`), "dd MMM yyyy");
}

function getPatientInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function PatientResult({ patient, onSelect }: { patient: Patient; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex min-h-16 w-full items-center gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      data-testid={`button-select-photo-patient-${patient.id}`}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
        {getPatientInitials(patient.name) || <UserRound className="h-5 w-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{patient.name}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Phone className="h-3 w-3" />
            {patient.phone}
          </span>
          <span className="flex items-center gap-1">
            <CalendarDays className="h-3 w-3" />
            {displayDate(patient.registrationDate)}
          </span>
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
    </button>
  );
}

export default function PatientPhotoStudio() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const deferredSearchQuery = useDeferredValue(searchQuery.trim().toLowerCase());

  const {
    data: patientsResponse,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["/api/patients"],
  });

  const patients = useMemo(
    () => extractPaginatedData<Patient>(patientsResponse),
    [patientsResponse],
  );

  const visiblePatients = useMemo(() => {
    if (!deferredSearchQuery) return patients.slice(0, 6);

    return patients
      .filter((patient) => {
        const name = patient.name.toLowerCase();
        const phone = patient.phone.toLowerCase();
        return name.includes(deferredSearchQuery) || phone.includes(deferredSearchQuery);
      })
      .sort((a, b) => {
        const aStartsWith = a.name.toLowerCase().startsWith(deferredSearchQuery) ? 0 : 1;
        const bStartsWith = b.name.toLowerCase().startsWith(deferredSearchQuery) ? 0 : 1;
        return aStartsWith - bStartsWith || a.name.localeCompare(b.name);
      })
      .slice(0, 10);
  }, [deferredSearchQuery, patients]);

  const selectPatient = (patient: Patient) => {
    setSelectedPatient(patient);
    setSearchQuery("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Camera className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Patient Photos</h1>
            <p className="text-sm text-muted-foreground">
              Capture, upload and compare treatment progress photos
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          className="min-h-11 sm:min-h-9"
          onClick={() => setShowInstallGuide(true)}
          data-testid="button-install-photo-app"
        >
          <Smartphone className="mr-2 h-4 w-4 text-primary" />
          Install on iPhone
        </Button>
      </div>

      {selectedPatient ? (
        <div className="space-y-6">
          <Card className="overflow-hidden border-border/80 shadow-sm">
            <div className="h-1 bg-primary" />
            <CardContent className="p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                    {getPatientInitials(selectedPatient.name) || <UserRound className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-lg font-semibold">{selectedPatient.name}</h2>
                      <Badge variant="outline">Selected patient</Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5" />
                        {selectedPatient.phone}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5" />
                        Registered {displayDate(selectedPatient.registrationDate)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    variant="outline"
                    className="min-h-11"
                    onClick={() => setSelectedPatient(null)}
                    data-testid="button-change-photo-patient"
                  >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Change Patient
                  </Button>
                  <Link href={`/patient/${selectedPatient.id}`}>
                    <Button variant="ghost" className="min-h-11 w-full sm:w-auto">
                      Full Patient Record
                      <ExternalLink className="ml-2 h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>

          <PatientPhotoGallery patientId={selectedPatient.id} />
        </div>
      ) : (
        <Card className="mx-auto w-full max-w-3xl overflow-hidden border-border/80 shadow-sm">
          <div className="h-1 bg-primary" />
          <CardHeader className="border-b bg-muted/20 pb-5">
            <CardTitle className="flex items-center gap-2 text-xl">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Search className="h-5 w-5" />
              </span>
              Find Patient
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Search by patient name or registered phone number.
            </p>
          </CardHeader>
          <CardContent className="space-y-5 p-4 sm:p-6">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search patient name or phone..."
                className="h-12 pl-10 text-base"
                autoFocus
                autoComplete="off"
                aria-label="Search patients by name or phone"
                data-testid="input-photo-patient-search"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium">
                {deferredSearchQuery ? "Search results" : "Recently registered patients"}
              </p>
              {!isLoading && (
                <span className="text-xs text-muted-foreground" aria-live="polite">
                  {visiblePatients.length} patient{visiblePatients.length === 1 ? "" : "s"}
                </span>
              )}
            </div>

            {isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-16 w-full rounded-lg" />
                ))}
              </div>
            ) : isError ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                Patient records could not be loaded. Please refresh and try again.
              </div>
            ) : visiblePatients.length === 0 ? (
              <div className="rounded-lg border border-dashed px-4 py-10 text-center">
                <UserRound className="mx-auto mb-3 h-9 w-9 text-muted-foreground" />
                <p className="font-medium">No matching patient found</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Check the spelling or try the registered phone number.
                </p>
              </div>
            ) : (
              <div className="space-y-2" role="list" aria-label="Patient search results">
                {visiblePatients.map((patient) => (
                  <div key={patient.id} role="listitem">
                    <PatientResult patient={patient} onSelect={() => selectPatient(patient)} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={showInstallGuide} onOpenChange={setShowInstallGuide}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-primary" />
              Add to iPhone Home Screen
            </DialogTitle>
            <DialogDescription>
              Open Patient Photos with one tap, straight to the camera.
            </DialogDescription>
          </DialogHeader>
          <ol className="space-y-2 text-sm">
            {installSteps.map((step, index) => (
              <li key={index} className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <Button className="w-full" onClick={() => setShowInstallGuide(false)}>
            Got it
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
