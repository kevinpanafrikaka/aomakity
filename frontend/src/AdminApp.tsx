import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import AdminPage from "./pages/AdminPage";

// Espace « admin » (admin.aomakity.com). Les adresses gardent le préfixe /admin (admin.aomakity.com/admin/site) pour
// ne rien changer aux pages de l'administration ; la racine y mène directement.
export default function AdminApp() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/admin/*" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
