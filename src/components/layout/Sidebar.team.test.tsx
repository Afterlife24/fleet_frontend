// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import { useAuthStore, type AuthUser } from '@/store/authStore';
import { renderScreen, setSessionReady } from '@/test-support/apiScreens';
import { Sidebar } from './Sidebar';

const member: AuthUser = {
  name: 'Mia', email: 'mia@xyz.test', role: 'Member', branchName: 'All Branches', avatarColor: '#2563eb',
  orgId: 'org-team-test', orgName: 'XYZ', isOwner: false, apiUserId: 'user-1', appCodes: [],
};

beforeEach(() => setSessionReady());
afterEach(cleanup);

describe('Sidebar Setup section', () => {
  it('shows Departments and Members to a member with users.manage (no Apps or Settings)', () => {
    useAuthStore.setState({ user: { ...member, permissions: ['users.manage'] }, isAuthenticated: true });
    renderScreen(<Sidebar />);
    const setup = within(screen.getByTestId('nav-group-Setup'));
    expect(setup.getByRole('link', { name: /Departments/ }).getAttribute('href')).toBe('/team/departments');
    expect(setup.getByRole('link', { name: /Members/ }).getAttribute('href')).toBe('/team/members');
    expect(setup.queryByRole('link', { name: /^Apps/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Team$/ })).toBeNull();
  });

  it('hides them from a member without users.manage', () => {
    useAuthStore.setState({ user: { ...member, permissions: [] }, isAuthenticated: true });
    renderScreen(<Sidebar />);
    expect(screen.queryByRole('link', { name: /Departments/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Members/ })).toBeNull();
  });

  it('shows them to the owner next to Apps and Settings', () => {
    useAuthStore.setState({ user: { ...member, role: 'Managing Director', isOwner: true }, isAuthenticated: true });
    renderScreen(<Sidebar />);
    const setup = within(screen.getByTestId('nav-group-Setup'));
    expect(setup.getByRole('link', { name: /Departments/ })).toBeTruthy();
    expect(setup.getByRole('link', { name: /Members/ })).toBeTruthy();
    expect(setup.getByRole('link', { name: /Apps/ })).toBeTruthy();
  });
});
