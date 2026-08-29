import { useState, useRef, useMemo, useDeferredValue } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { format } from "date-fns";
import {
  Camera,
  Upload,
  Search,
  User,
  Phone,
  Calendar,
  Sparkles,
  ArrowLeft,
  Share2,
  CheckCircle2,
  XCircle,
  Clock,
  Images,
  Trash2,
  Smartphone,
  Tag,
  Plus
} from "lucide-react";
import type { Patient, PatientPhoto } from "@shared/schema";
import { extractPaginatedData } from "@/lib/utils";
import { uploadPatientPhoto } from "@/lib/patientPhotos";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { BeforeAfterSlider } from "@/components/before-after-slider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

function formatDate(dateStr: string) {
  try {
    return format(new Date(`${dateStr}T00:00:00`), "dd MMM yyyy");
  } catch {
    return dateStr;
  }
}

export default function DoctorPhotoCam() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const deferredSearch = useDeferredValue(searchQuery.trim().toLowerCase());

  // Photo state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [capturedAt, setCapturedAt] = useState(format(new Date(), "yyyy-MM-dd"));
  const [photoTag, setPhotoTag] = useState<"before" | "after" | "progress">("progress");
  const [showPwaGuide, setShowPwaGuide] = useState(false);

  const captureInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Fetch patients
  const { data: patientsData, isLoading: isLoadingPatients } = useQuery({
    queryKey: ["/api/patients"],
  });

  const patients = useMemo(() => extractPaginatedData<Patient>(patientsData), [patientsData]);

  const filteredPatients = useMemo(() => {
    if (!deferredSearch) return patients.slice(0, 6);
    return patients.filter(
      (p) => p.name.toLowerCase().includes(deferredSearch) || p.phone.includes(deferredSearch)
    ).slice(0, 10);
  }, [deferredSearch, patients]);

  // Fetch photos for selected patient
  const { data: photos = [], isLoading: isLoadingPhotos } = useQuery<PatientPhoto[]>({
    queryKey: ["/api/patients", selectedPatient?.id, "photos"],
    enabled: !!selectedPatient?.id,
  });

  // Photo upload mutation
  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPatient) throw new Error("Please select a patient.");
      if (!selectedFile) throw new Error("Please capture or choose a photo.");
      return uploadPatientPhoto(selectedPatient.id, selectedFile, capturedAt);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["/api/patients", selectedPatient?.id, "photos"],
      });
      toast({
        title: "Photo Saved!",
        description: `Photo added to ${selectedPatient?.name}'s medical records.`,
      });
      setSelectedFile(null);
      setCapturedAt(format(new Date(), "yyyy-MM-dd"));
    },
    onError: (err: Error) => {
      toast({
        title: "Upload Failed",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  // Delete photo mutation
  const deleteMutation = useMutation({
    mutationFn: (photoId: string) => apiRequest("DELETE", `/api/patient-photos/${photoId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["/api/patients", selectedPatient?.id, "photos"],
      });
      toast({ title: "Photo Deleted", description: "Photo removed successfully." });
    },
  });

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: "Invalid file", description: "Please select an image file.", variant: "destructive" });
      return;
    }
    setSelectedFile(file);
  };

  const beforePhoto = photos[0];
  const afterPhoto = photos[photos.length - 1];

  return (
    <div className="mx-auto max-w-md min-h-screen bg-background pb-16 px-4 pt-3 sm:max-w-2xl">
      {/* Hidden file inputs */}
      <input
        ref={captureInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          handleFilePicked(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          handleFilePicked(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {/* Top Mobile Bar */}
      <div className="sticky top-0 z-30 mb-4 flex items-center justify-between border-b bg-background/95 pb-3 pt-1 backdrop-blur">
        <div className="flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Camera className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight">Doctor Photo Cam</h1>
            <p className="text-xs text-muted-foreground">iPhone Camera & Visual Studio</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={() => setShowPwaGuide(true)}
            title="Install on iPhone Home Screen"
          >
            <Smartphone className="mr-1 h-3.5 w-3.5 text-primary" />
            Install App
          </Button>
          <Link href="/">
            <Button variant="outline" size="sm" className="h-8 px-2 text-xs">
              <ArrowLeft className="mr-1 h-3.5 w-3.5" />
              Exit
            </Button>
          </Link>
        </div>
      </div>

      {/* Main Content Area */}
      {!selectedPatient ? (
        <Card className="border-border/80 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <User className="h-5 w-5 text-primary" />
              Select Patient by Name
            </CardTitle>
            <CardDescription>
              Search patient name or mobile number to capture or view photos.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search patient name or phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-12 pl-9 text-base"
                autoFocus
              />
            </div>

            {isLoadingPatients ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-lg" />
                ))}
              </div>
            ) : filteredPatients.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No patient found with that name.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredPatients.map((patient) => (
                  <button
                    key={patient.id}
                    type="button"
                    onClick={() => {
                      setSelectedPatient(patient);
                      setSearchQuery("");
                    }}
                    className="flex w-full items-center justify-between rounded-xl border bg-card p-3 text-left transition-all hover:border-primary hover:bg-primary/5 active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">
                        {patient.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-semibold text-foreground">{patient.name}</div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Phone className="h-3 w-3" /> {patient.phone}
                          </span>
                        </div>
                      </div>
                    </div>
                    <Badge variant="secondary" className="text-xs">
                      Select →
                    </Badge>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Active Patient Card */}
          <div className="flex items-center justify-between rounded-xl border bg-card p-3 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold">
                {selectedPatient.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h2 className="font-bold text-base">{selectedPatient.name}</h2>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Phone className="h-3 w-3" /> {selectedPatient.phone}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedPatient(null);
                setSelectedFile(null);
              }}
              className="h-8 text-xs"
            >
              Switch Patient
            </Button>
          </div>

          {/* Quick Camera Capture Box */}
          <Card className="border-primary/30 shadow-md">
            <CardHeader className="pb-3 pt-4">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Camera className="h-5 w-5 text-primary" />
                  Capture Patient Photo
                </span>
                <Badge variant="outline" className="text-xs font-normal">
                  iOS Optimized
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!selectedFile ? (
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    size="lg"
                    className="flex h-24 flex-col items-center justify-center gap-1.5 rounded-xl bg-primary text-primary-foreground shadow-md hover:bg-primary/90 active:scale-95"
                    onClick={() => captureInputRef.current?.click()}
                  >
                    <Camera className="h-7 w-7" />
                    <span className="font-bold text-sm">Take Photo</span>
                    <span className="text-[10px] opacity-80">(Camera)</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="flex h-24 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-primary/40 hover:border-primary hover:bg-primary/5 active:scale-95"
                    onClick={() => galleryInputRef.current?.click()}
                  >
                    <Upload className="h-7 w-7 text-primary" />
                    <span className="font-bold text-sm text-foreground">Upload Photo</span>
                    <span className="text-[10px] text-muted-foreground">(Gallery)</span>
                  </Button>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border bg-muted/20 p-3">
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border bg-black">
                    <img
                      src={URL.createObjectURL(selectedFile)}
                      alt="Captured photo preview"
                      className="h-full w-full object-contain"
                    />
                    <Badge className="absolute left-2 top-2 bg-black/70 text-white backdrop-blur">
                      Preview
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs font-semibold">Captured Date</Label>
                      <Input
                        type="date"
                        value={capturedAt}
                        onChange={(e) => setCapturedAt(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div>
                      <Label className="text-xs font-semibold">Stage Tag</Label>
                      <div className="flex rounded-md border bg-background p-0.5">
                        <button
                          type="button"
                          onClick={() => setPhotoTag("before")}
                          className={`flex-1 rounded py-1 text-[11px] font-medium transition-colors ${
                            photoTag === "before"
                              ? "bg-amber-500 text-white"
                              : "text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          Before
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhotoTag("after")}
                          className={`flex-1 rounded py-1 text-[11px] font-medium transition-colors ${
                            photoTag === "after"
                              ? "bg-emerald-500 text-white"
                              : "text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          After
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => setSelectedFile(null)}
                    >
                      Cancel / Retake
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="flex-1 bg-primary font-semibold"
                      disabled={uploadMutation.isPending}
                      onClick={() => uploadMutation.mutate()}
                    >
                      {uploadMutation.isPending ? "Uploading..." : "Save to Patient"}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Interactive Before & After Visual Slider Showcase */}
          {isLoadingPhotos ? (
            <Skeleton className="h-64 w-full rounded-xl" />
          ) : photos.length >= 2 ? (
            <Card className="border-border/80 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="h-5 w-5 text-amber-500" />
                  Before & After Interactive Comparison
                </CardTitle>
                <CardDescription>
                  Drag the slider handle to interactively compare progress photos.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <BeforeAfterSlider
                  beforePhoto={beforePhoto}
                  afterPhoto={afterPhoto}
                  patientName={selectedPatient.name}
                />
              </CardContent>
            </Card>
          ) : null}

          {/* Photo Gallery Timeline */}
          <Card className="border-border/80 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Images className="h-5 w-5 text-primary" />
                  Patient Photo Timeline ({photos.length})
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {photos.length === 0 ? (
                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No photos uploaded yet. Tap "Take Photo" above to add the first photo.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {photos.map((photo, index) => (
                    <div
                      key={photo.id}
                      className="group relative overflow-hidden rounded-xl border bg-muted/20"
                    >
                      <a href={photo.url} target="_blank" rel="noreferrer">
                        <img
                          src={photo.url}
                          alt={`Patient photo ${index + 1}`}
                          className="aspect-square w-full object-cover"
                          loading="lazy"
                        />
                      </a>
                      <div className="flex items-center justify-between border-t bg-background px-2 py-1 text-[11px]">
                        <span className="font-medium">{formatDate(photo.capturedAt)}</span>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <button
                              type="button"
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete this photo?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This photo will be removed permanently.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => deleteMutation.mutate(photo.id)}
                                className="bg-destructive text-destructive-foreground"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* iPhone Home Screen Install Modal */}
      <Dialog open={showPwaGuide} onOpenChange={setShowPwaGuide}>
        <DialogContent className="max-w-xs rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Smartphone className="h-5 w-5 text-primary" />
              Add to iPhone Home Screen
            </DialogTitle>
            <DialogDescription className="text-xs">
              Install Doctor Photo Cam on your iPhone home screen for 1-tap instant camera access!
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-2 text-xs">
            <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 p-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                1
              </span>
              <p>
                Open this page in <strong>Safari</strong> on your iPhone.
              </p>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 p-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                2
              </span>
              <p>
                Tap the <strong>Share button</strong> <Share2 className="inline h-3.5 w-3.5 text-primary" /> at the bottom of Safari.
              </p>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 p-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                3
              </span>
              <p>
                Scroll down and tap <strong>"Add to Home Screen"</strong>.
              </p>
            </div>
          </div>
          <Button className="mt-2 w-full text-xs" onClick={() => setShowPwaGuide(false)}>
            Got it
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
