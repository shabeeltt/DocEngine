"use client";

import { useState } from "react";
import CreateTemplateModal from "./CreateTemplateModal";
import TemplateList, { TemplateRow } from "./TemplateList";

interface ConsoleClientProps {
  initialTemplates: TemplateRow[];
  userId: string;
}

export default function ConsoleClient({
  initialTemplates,
  userId,
}: ConsoleClientProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-primary">
            Document Templates
          </h1>
          <p className="text-xs text-muted mt-0.5 leading-normal">
            Design structured templates with dynamic placeholders and run batch generations.
          </p>
        </div>

        <button
          onClick={() => setIsCreateOpen(true)}
          className="px-4 py-2 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-sm self-start sm:self-auto"
        >
          New Template
        </button>
      </div>

      <TemplateList
        templates={initialTemplates}
        userId={userId}
        onOpenCreate={() => setIsCreateOpen(true)}
      />

      <CreateTemplateModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        userId={userId}
      />
    </div>
  );
}
