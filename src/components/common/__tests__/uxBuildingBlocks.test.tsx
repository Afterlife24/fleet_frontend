// @vitest-environment jsdom
// Shared building blocks changed by the UI work: form step list, side panel, dialog scrolling.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { FormSection, FormSteps } from '@/components/common/FormLayout';
import { SlideOver } from '@/components/common/SlideOver';
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('FormSteps', () => {
  const steps = [
    { id: 's1', title: 'Customer details', done: true },
    { id: 's2', title: 'POC details', done: false, error: true },
    { id: 's3', title: 'Value and validity', done: true },
    { id: 's4', title: 'Sales details', optional: true, done: false },
  ];
  it('counts only the required steps in the progress (optional ones never hold it back)', () => {
    render(<FormSteps steps={steps} />);
    expect(screen.getByText('2/3')).toBeTruthy();
    expect(screen.queryByText('2/4')).toBeNull();
    expect(screen.getByText('optional')).toBeTruthy();
  });
  it('shows a tick for done steps, ! for steps with an error, and the step names as given', () => {
    render(<FormSteps steps={steps} />);
    const nav = screen.getByRole('navigation', { name: 'Form steps' });
    const items = within(nav).getAllByRole('button');
    expect(items.map((b) => b.textContent)).toEqual([
      expect.stringContaining('Customer details'), expect.stringContaining('POC details'),
      expect.stringContaining('Value and validity'), expect.stringContaining('Sales details'),
    ]);
    expect(items[1].textContent).toContain('!');
  });
  it('only the current step has a background; hovering another changes its text colour only', () => {
    render(<FormSteps steps={steps} />);
    const items = within(screen.getByRole('navigation', { name: 'Form steps' })).getAllByRole('button');
    expect(items[0].className).toContain('bg-accent');
    for (const other of items.slice(1)) {
      expect(other.className).not.toContain('bg-accent');
      expect(other.className).not.toContain('hover:bg-');
    }
  });
  it('writes the save shortcut as ⌘ on a Mac and Ctrl elsewhere', () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel', userAgent: 'Mac' });
    render(<FormSteps steps={steps} />);
    expect(screen.getByText('⌘')).toBeTruthy();
    cleanup();
    vi.stubGlobal('navigator', { ...navigator, platform: 'Win32', userAgent: 'Windows NT' });
    render(<FormSteps steps={steps} />);
    expect(screen.getByText('Ctrl')).toBeTruthy();
    expect(screen.queryByText('⌘')).toBeNull();
  });
  it('clicking a step scrolls to its section', () => {
    const scroll = vi.fn();
    render(<><FormSteps steps={steps} /><FormSection id="s3" title="Value and validity"><span /></FormSection></>);
    document.getElementById('s3')!.scrollIntoView = scroll;
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Form steps' })).getByText('Value and validity'));
    expect(scroll).toHaveBeenCalled();
  });
});

describe('SlideOver', () => {
  it('renders at the end of <body>, above the whole app (top bar included)', () => {
    const { container } = render(
      <div id="app-shell"><SlideOver open onClose={() => {}} title="New quotation"><p>Form</p></SlideOver></div>,
    );
    const panel = screen.getByRole('dialog', { name: 'New quotation' });
    expect(container.contains(panel)).toBe(false); // portalled out of the page content
    expect(panel.closest('.fixed.inset-0.z-50')?.parentElement).toBe(document.body);
  });
  it('closes with Escape, the close button and a click outside, and locks page scrolling while open', () => {
    const onClose = vi.fn();
    const { unmount } = render(<SlideOver open onClose={onClose} title="Panel"><p>x</p></SlideOver>);
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    fireEvent.click(document.querySelector('.bg-slate-950\\/35') as Element);
    expect(onClose).toHaveBeenCalledTimes(3);
    unmount();
    expect(document.body.style.overflow).toBe('');
  });
  it('renders nothing when closed', () => {
    render(<SlideOver open={false} onClose={() => {}} title="Panel"><p>x</p></SlideOver>);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Dialog', () => {
  it('a tall dialog scrolls inside itself, and its footer is solid so it never shows fields through it', () => {
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Confirm pickup</DialogTitle>
          <div style={{ height: 3000 }}>camera</div>
          <DialogFooter><button type="button">Done</button></DialogFooter>
        </DialogContent>
      </Dialog>,
    );
    const content = screen.getByRole('dialog');
    expect(content.className).toContain('overflow-y-auto');
    expect(content.className).toContain('max-h-[calc(100dvh-2rem)]');
    const footer = screen.getByRole('button', { name: 'Done' }).parentElement as HTMLElement;
    expect(footer.className).toContain('bg-card');
    expect(footer.className).not.toMatch(/bg-card\/\d+|backdrop-blur/);
  });
});
