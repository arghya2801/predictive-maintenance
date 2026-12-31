type Props = { name: string; caught: number; failures: number };

/** One mark per real failure: filled if the model caught it, hollow if it didn't. */
export default function FailureDots({ name, caught, failures }: Props) {
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-4">
        <span>{name}</span>
        <span className="shrink-0 font-display text-2xl font-semibold">
          {caught} of {failures}
        </span>
      </figcaption>
      <div className="mt-2 grid grid-cols-[repeat(17,minmax(0,1fr))] gap-1.5" aria-hidden>
        {Array.from({ length: failures }, (_, i) => (
          <span
            key={i}
            className={`aspect-square rounded-full border-2 ${i < caught ? "border-brand bg-brand" : "border-alert"}`}
          />
        ))}
      </div>
    </figure>
  );
}
