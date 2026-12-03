"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ExternalLink, FileText, X } from "lucide-react";

interface EventPdf { id: string; displayText: string; size: number }

export function EventDocumentViewer({ documents }: { documents: EventPdf[] }) {
    const [selected, setSelected] = useState<EventPdf | null>(null);
    const [loading, setLoading] = useState(false);
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        if (!selected) return;
        const dialog = dialogRef.current;
        if (!dialog) return;
        dialog.showModal();
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { dialog.close(); document.body.style.overflow = previousOverflow; };
    }, [selected]);

    function open(document: EventPdf) {
        setLoading(true);
        setSelected(document);
    }

    return <>
        <ul className="mt-6 divide-y divide-border">{documents.map((document) => <li key={document.id} className="flex items-center gap-3 py-4 sm:gap-4">
            <button type="button" onClick={() => open(document)} className="flex min-w-0 flex-1 items-center gap-3 text-left hover:text-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange" aria-haspopup="dialog">
                <FileText className="h-6 w-6 shrink-0 text-orange" />
                <span className="min-w-0"><span className="block break-words font-heading text-lg font-semibold">{document.displayText}</span><span className="block text-xs text-muted">PDF · {(document.size / 1024).toFixed(0)} KB</span></span>
            </button>
            <a href={`/api/event-documents/${document.id}`} download aria-label={`Download ${document.displayText}`} title={`Download ${document.displayText}`} className="shrink-0 p-2 text-orange hover:bg-orange/10"><Download className="h-5 w-5" /></a>
        </li>)}</ul>
        <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); setSelected(null); }} aria-labelledby="event-pdf-viewer-title" className="m-auto h-[calc(100dvh_-_1rem)] max-h-[calc(100dvh_-_1rem)] w-[calc(100%_-_1rem)] max-w-[1600px] border border-border bg-background p-0 text-foreground backdrop:bg-black/70">
            {selected && <div className="flex h-full min-h-0 flex-col">
                <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
                    <h3 id="event-pdf-viewer-title" className="min-w-0 flex-1 font-heading text-lg font-semibold break-words">{selected.displayText}</h3>
                    <a href={`/api/event-documents/${selected.id}?view=inline`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-orange"><ExternalLink className="h-4 w-4" />Open PDF</a>
                    <a href={`/api/event-documents/${selected.id}`} download className="inline-flex items-center gap-2 text-sm text-orange"><Download className="h-4 w-4" />Download PDF</a>
                    <button type="button" onClick={() => setSelected(null)} aria-label="Close PDF viewer" title="Close PDF viewer" className="shrink-0 p-2 hover:text-orange"><X className="h-5 w-5" /></button>
                </header>
                {loading && <p role="status" className="px-4 py-2 text-sm text-muted">Loading PDF...</p>}
                <iframe key={selected.id} src={`/api/event-documents/${selected.id}?view=inline#toolbar=1`} title={selected.displayText} onLoad={() => setLoading(false)} className="min-h-0 w-full flex-1 border-0 bg-white" />
            </div>}
        </dialog>
    </>;
}