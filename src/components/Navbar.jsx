import { useAuth } from '../store/useAuth';

export default function Navbar() {
  const { user, logout } = useAuth();

  return (
    <header className="navbar">
      <div className="navbar-brand">
        <span>NutriMarket</span>
      </div>
      <div className="navbar-user">
        <span className="badge-user">{user?.name || user?.email || 'Usuario'}</span>
        <button className="btn btn-outline" onClick={logout}>
          Cerrar sesión
        </button>
      </div>
    </header>
  );
}