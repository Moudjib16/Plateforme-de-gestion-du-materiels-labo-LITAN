// Champ de formulaire : libellé, aide et erreur reliés au contrôle (aria-describedby).
// Partagé par le formulaire matériel (LIT-04) et le formulaire de compte (LIT-02).

/** Recette « champ » de l'écran de connexion. */
export const controlClass =
  "mt-1 h-11 w-full rounded-md border border-grey bg-white px-3 text-base text-navy placeholder:text-grey focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white aria-[invalid=true]:border-orange disabled:cursor-not-allowed disabled:bg-surface disabled:text-grey";

export type FieldAria<Name extends string> = {
  id: Name;
  name: Name;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
  required?: boolean;
};

type FieldProps<Name extends string> = {
  name: Name;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: (aria: FieldAria<Name>) => React.ReactNode;
};

export function Field<Name extends string>({
  name,
  label,
  required,
  hint,
  error,
  className,
  children,
}: FieldProps<Name>) {
  const describedBy = [hint ? `${name}-hint` : null, error ? `${name}-error` : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={className}>
      <label htmlFor={name} className="block text-base font-medium text-navy">
        {label}
        {required ? <span aria-hidden> *</span> : null}
      </label>
      {children({
        id: name,
        name,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
        required: required || undefined,
      })}
      {hint ? (
        <p id={`${name}-hint`} className="mt-1 text-xs text-grey">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${name}-error`} className="mt-1 text-sm font-medium text-navy">
          {error}
        </p>
      ) : null}
    </div>
  );
}
