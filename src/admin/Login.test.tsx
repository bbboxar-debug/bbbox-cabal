import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {sectionFromHash} from './AdminNav';
import Login from './Login';

const respond = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, {status})));

const type = (value: string) => fireEvent.change(screen.getByLabelText('Contraseña de administración'), {target: {value}});
const submit = () => fireEvent.click(screen.getByRole('button', {name: 'Ingresar al panel'}));

describe('login del panel', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('no deja enviar sin contraseña y permite mostrarla u ocultarla', () => {
    render(<Login onLoggedIn={() => {}} />);
    expect(screen.getByRole('button', {name: 'Ingresar al panel'})).toHaveProperty('disabled', true);
    const input = screen.getByLabelText('Contraseña de administración') as HTMLInputElement;
    expect(input.type).toBe('password');
    fireEvent.click(screen.getByRole('button', {name: 'Mostrar contraseña'}));
    expect(input.type).toBe('text');
    fireEvent.click(screen.getByRole('button', {name: 'Ocultar contraseña'}));
    expect(input.type).toBe('password');
  });

  it('ingresa y avisa al panel', async () => {
    respond(200, {ok: true});
    const onLoggedIn = vi.fn();
    render(<Login onLoggedIn={onLoggedIn} />);
    type('clave');
    submit();
    await waitFor(() => expect(onLoggedIn).toHaveBeenCalled());
  });

  it.each([
    [401, /no es correcta/],
    [429, /demasiados intentos/i],
    [503, /no está configurado/]
  ])('muestra un mensaje claro ante HTTP %i', async (status, message) => {
    respond(status, {error: 'x'});
    const onLoggedIn = vi.fn();
    render(<Login onLoggedIn={onLoggedIn} />);
    type('clave');
    submit();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(message));
    expect(onLoggedIn).not.toHaveBeenCalled();
  });

  it('muestra el aviso de sesión vencida', () => {
    render(<Login onLoggedIn={() => {}} notice="Tu sesión venció. Volvé a ingresar para seguir." />);
    expect(screen.getByText(/sesión venció/)).toBeTruthy();
  });
});

describe('navegación del panel', () => {
  it('elige la sección según la URL y por defecto muestra pedidos', () => {
    expect(sectionFromHash('#productos')).toBe('productos');
    expect(sectionFromHash('#banner')).toBe('banner');
    expect(sectionFromHash('')).toBe('pedidos');
    expect(sectionFromHash('#otra')).toBe('pedidos');
  });
});
