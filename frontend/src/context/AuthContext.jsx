import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { loginUser, registerUser } from "../services/api.js";

const AuthContext = createContext(null);

const readStoredSession = () => {
  const storedToken = localStorage.getItem("token");
  const storedUserRaw = localStorage.getItem("user");

  if (!storedToken) {
    localStorage.removeItem("user");
    return { token: null, user: null };
  }

  try {
    const parsedUser = storedUserRaw ? JSON.parse(storedUserRaw) : null;
    return { token: storedToken, user: parsedUser };
  } catch {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    return { token: null, user: null };
  }
};

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readStoredSession);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setSession({ token: null, user: null });
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
    };
  }, [logout]);

  const login = async ({ email, password }) => {
    const data = await loginUser({ email, password });
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));
    setSession({ token: data.token, user: data.user });
    return data;
  };

  const register = async ({ name, email, password }) => {
    return registerUser({ name, email, password });
  };

  const value = {
    user: session.user,
    token: session.token,
    isAuthenticated: Boolean(session.token),
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return context;
}
