import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Login from '../pages/Login';

const mockLogin = jest.fn();

jest.mock('../store/useAuth', () => ({
  useAuth: () => ({
    login: mockLogin,
    user: null,
    token: null,
  }),
}));

jest.mock('../api/axiosClient', () => ({
  post: jest.fn(),
}));

describe('Componente Login (NutriMarket Frontend)', () => {
  test('renderiza los campos de correo, contraseña y el botón de ingresar', () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const inputs = document.querySelectorAll('input');
    expect(inputs.length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  test('permite escribir credenciales en los campos del formulario', () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const emailInput = document.querySelector('input[type="email"]');
    const passInput = document.querySelector('input[type="password"]');

    fireEvent.change(emailInput, { target: { value: 'admin@nutrimarket.com' } });
    fireEvent.change(passInput, { target: { value: 'Admin123*' } });

    expect(emailInput.value).toBe('admin@nutrimarket.com');
    expect(passInput.value).toBe('Admin123*');
  });
});