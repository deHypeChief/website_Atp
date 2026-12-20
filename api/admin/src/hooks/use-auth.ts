import { login, loginCode, register, verify } from "@/apis/auth";
import { toast } from "./use-toast";

export const useAuth = () => {
    async function adminLogout() {
        localStorage.removeItem('admin-payload');
        toast({
            variant: "default",
            title: "Signed out",
        })
    };

    async function adminRegister(payload: { adminName: string; adminEmail: string; pin: string }) {
        const data = await register(payload);
        return data
    };

    async function adminLogin(payload: { adminEmail: string; pin: string }) {
        try {
            const data = await login(payload);
            // Two-step sign-in: the PIN was right, now the app code is needed.
            if (data.data?.needsCode) return { needsCode: true, ticket: data.data.ticket as string };
            localStorage.setItem('admin-payload', JSON.stringify(data.data.data));
            toast({
                variant: "default",
                title: "Signed in",
            })
            return { signedIn: true }
        } catch (err: any) {
            console.error(err)
            toast({
                variant: "destructive",
                title: "Couldn't sign in",
                // The server answers "Invalid credentials" (text) or { message } (e.g. locked after wrong PINs).
                description: typeof err?.response?.data === "string" ? (err.response.data === "Invalid credentials" ? "Check your email and PIN." : err.response.data) : err?.response?.data?.message || "Check your connection and try again.",
            })
        }
    };

    async function adminLoginCode(payload: { ticket: string, code: string }) {
        try {
            const data = await loginCode(payload);
            localStorage.setItem('admin-payload', JSON.stringify(data.data.data));
            toast({ variant: "default", title: "Signed in" })
            return { signedIn: true }
        } catch (err: any) {
            toast({ variant: "destructive", title: "Couldn't sign in", description: err?.response?.data?.message || "Try again." })
            return { signedIn: false, expired: err?.response?.status === 401 }
        }
    }

    async function isAuthenticated() {
        const storedPayload = localStorage.getItem('admin-payload');

        if (!storedPayload) {
            return false;
        }
        try {
            const data = await verify({ token: await JSON.parse(storedPayload)?.auth.token })
            if (data.isValid) {
                return JSON.parse(storedPayload);
            } else {
                await adminLogout();
                return false;
            }
        } catch (error) {
            console.error("Error verifying token:", error);
            await adminLogout(); 
            return false;
        }
    }

    function admin() {
        const storedPayload = localStorage.getItem('admin-payload');

        if (!storedPayload) {
            adminLogout();
            return null;
        }

        try {
            const isAuth = JSON.parse(storedPayload);
            if (!isAuth?.admin) {
                adminLogout();
                return null;
            }
            return isAuth.admin; // Return admin details if authenticated
        } catch (error) {
            console.error("Error parsing admin payload:", error);
            adminLogout();
            return null;
        }
    }


    return { isAuthenticated, adminLogout, adminLogin, adminLoginCode, adminRegister, admin };
};

export type AuthContext = ReturnType<typeof useAuth>;