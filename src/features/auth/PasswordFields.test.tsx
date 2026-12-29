// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PASSWORD_POLICY_HINT, PasswordFields, newPasswordProblem, serverPasswordProblem } from './PasswordFields';

afterEach(cleanup);

describe('password rules shown to the user', () => {
  it('names what is wrong with a new password and its confirmation', () => {
    expect(newPasswordProblem('short', 'short')).toMatch(/^Password: /);
    expect(newPasswordProblem('Strong12345', 'Strong12346')).toBe('The passwords do not match.');
    expect(newPasswordProblem('Strong12345', 'Strong12345')).toBeNull();
  });
  it('puts the server reasons into words', () => {
    expect(serverPasswordProblem('too_short')).toBe('Password: At least 10 characters.');
    expect(serverPasswordProblem('weak')).toContain('uppercase');
    expect(serverPasswordProblem(undefined)).toBeNull();
  });
});

describe('PasswordFields', () => {
  it('shows the policy hint, a live mismatch message and a show/hide toggle', () => {
    const onPassword = vi.fn();
    const onConfirm = vi.fn();
    const { rerender } = render(<PasswordFields password="Strong12345" confirm="" onPassword={onPassword} onConfirm={onConfirm} />);
    expect(screen.getByText(PASSWORD_POLICY_HINT)).toBeTruthy();
    expect(screen.queryByTestId('password-mismatch')).toBeNull();
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Strong1' } });
    expect(onConfirm).toHaveBeenCalledWith('Strong1');
    rerender(<PasswordFields password="Strong12345" confirm="Strong1" onPassword={onPassword} onConfirm={onConfirm} />);
    expect(screen.getByTestId('password-mismatch').textContent).toBe('The passwords do not match.');
    const input = screen.getByLabelText('New password') as HTMLInputElement;
    expect(input.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect((screen.getByLabelText('New password') as HTMLInputElement).type).toBe('text');
  });
});
