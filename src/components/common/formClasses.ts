// Field classes shared by forms (see FormLayout).
/** Native <select> and <textarea> with the same look as <Input>. */
export const FIELD_CLASS =
  'w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground shadow-sm transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:bg-muted/50 disabled:opacity-70';
export const SELECT_CLASS = `h-9 cursor-pointer ${FIELD_CLASS}`;
export const TEXTAREA_CLASS = `min-h-[72px] py-2 ${FIELD_CLASS}`;
/** Adds the error border to a field. */
export const invalid = (hasError: unknown) => (hasError ? 'border-rose-400 focus-visible:border-rose-500 focus-visible:ring-rose-500/15' : '');
