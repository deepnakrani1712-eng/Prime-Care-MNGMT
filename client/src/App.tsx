import { useEffect, useState } from "react";
import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import { Navbar } from "@/components/navbar";
import Dashboard from "@/pages/dashboard";
import Registration from "@/pages/registration";
import PatientDetails from "@/pages/patient-details";
import PatientPhotoStudio from "@/pages/patient-photo-studio";
import BillingCreate from "@/pages/billing-create";
import BillingManage from "@/pages/bills";
import Medicines from "@/pages/medicines";
import Treatments from "@/pages/treatments";
import Expenses from "@/pages/expenses";
import AppointmentMaster from "@/pages/appointment-master";
import Reports from "@/pages/reports";
import AuthPage from "@/pages/auth-page";
import NotFound from "@/pages/not-found";
import CRM from "@/pages/crm";
import UsersManager from "@/pages/users";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { Loader2 } from "lucide-react";

function ProtectedRoute(props: { component: React.ComponentType<any>, path?: string, allowedRoles?: string[] }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-border" />
      </div>
    );
  }

  if (!user) {
    return <Redirect to="/auth" />;
  }

  if (props.allowedRoles && !props.allowedRoles.includes(user.role)) {
    if (user.role === "marketing") {
      return <Redirect to="/crm" />;
    }
    return <Redirect to="/" />;
  }

  return <Route path={props.path} component={props.component} />;
}

function Router() {
  return (
    <Switch>
      <Route path="/auth" component={AuthPage} />
      <ProtectedRoute path="/" component={Dashboard} allowedRoles={["admin"]} />
      <ProtectedRoute path="/registration" component={Registration} allowedRoles={["admin"]} />
      <ProtectedRoute path="/patient/:id" component={PatientDetails} allowedRoles={["admin"]} />
      <ProtectedRoute path="/patient-photos" component={PatientPhotoStudio} allowedRoles={["admin"]} />
      {/* Old Doctor Photo Cam link, kept so saved home-screen shortcuts still open */}
      <Route path="/doctor-cam"><Redirect to="/patient-photos" /></Route>
      <ProtectedRoute path="/billing" component={BillingCreate} allowedRoles={["admin"]} />
      <ProtectedRoute path="/bills" component={BillingManage} allowedRoles={["admin"]} />
      <ProtectedRoute path="/medicines" component={Medicines} allowedRoles={["admin"]} />
      <ProtectedRoute path="/treatments" component={Treatments} allowedRoles={["admin"]} />
      <ProtectedRoute path="/expenses" component={Expenses} allowedRoles={["admin"]} />
      <ProtectedRoute path="/appointments" component={AppointmentMaster} allowedRoles={["admin"]} />
      <ProtectedRoute path="/reports" component={Reports} allowedRoles={["admin"]} />
      <ProtectedRoute path="/users" component={UsersManager} allowedRoles={["admin"]} />
      <ProtectedRoute path="/crm" component={CRM} allowedRoles={["admin", "marketing"]} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ThemeProvider defaultTheme="light" storageKey="clinic-care-theme">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <TooltipProvider>
            <div className="min-h-screen bg-background pb-20">
              <Navbar />
              <main>
                <Router />
              </main>
            </div>
            <footer className="fixed left-0 bottom-0 z-40 w-full h-12 border-t bg-card/95 text-sm flex items-center justify-center text-muted-foreground backdrop-blur">
              <div className="max-w-[1600px] mx-auto px-4 text-center">
                <a
                  href="https://nakranitechno.onrender.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline hover:text-primary transition-colors cursor-pointer"
                >
                  Copyright © {new Date().getFullYear()} Nakrani Techno & Solution LLP. All Rights Reserved.
                </a>
              </div>
            </footer>
            <Toaster />
          </TooltipProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
