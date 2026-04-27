"use client";

import { useState, useRef, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import type { DomainModel } from "@/lib/mock/generators";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

interface DomainModelHeaderProps {
  model: DomainModel;
}

export function DomainModelHeader({ model }: DomainModelHeaderProps) {
  const updateModelField = useDomainModelerStore((s) => s.updateModelField);
  const [editingName, setEditingName] = useState(false);
  const [editingDesc, setEditingDesc] = useState(false);
  const [name, setName] = useState(model.name);
  const [desc, setDesc] = useState(model.description);
  const nameRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { setName(model.name); }, [model.name]);
  useEffect(() => { setDesc(model.description); }, [model.description]);

  const saveName = () => {
    if (name.trim() && name !== model.name) {
      updateModelField(model.id, "name", name.trim());
    } else {
      setName(model.name);
    }
    setEditingName(false);
  };

  const saveDesc = () => {
    if (desc !== model.description) {
      updateModelField(model.id, "description", desc);
    }
    setEditingDesc(false);
  };

  useEffect(() => {
    if (editingName) nameRef.current?.focus();
  }, [editingName]);

  useEffect(() => {
    if (editingDesc) descRef.current?.focus();
  }, [editingDesc]);

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        {model.tags[0] && (
          <span className="bg-primary text-on-primary px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase">
            {model.tags[0]}
          </span>
        )}
        <span className="bg-surface-container-high text-on-surface-variant px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase">
          ■ ACTIVE MODEL
        </span>
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest ml-2">
          V{model.version}
        </span>
      </div>

      {/* Editable name */}
      {editingName ? (
        <input
          ref={nameRef}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => { if (e.key === "Enter") saveName(); if (e.key === "Escape") { setName(model.name); setEditingName(false); } }}
          className="font-headline text-[length:var(--text-headline-lg)] text-on-surface bg-transparent border-b-2 border-primary outline-none w-full"
        />
      ) : (
        <h1
          onClick={() => setEditingName(true)}
          className="font-headline text-[length:var(--text-headline-lg)] text-on-surface cursor-pointer hover:text-primary transition-colors flex items-center gap-2 group"
        >
          {model.name}
          <Icon name="edit" size={18} className="opacity-0 group-hover:opacity-50 transition-opacity" />
        </h1>
      )}

      {/* Editable description */}
      {editingDesc ? (
        <textarea
          ref={descRef}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          onBlur={saveDesc}
          onKeyDown={(e) => { if (e.key === "Escape") { setDesc(model.description); setEditingDesc(false); } }}
          rows={2}
          className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mt-2 bg-transparent border-b-2 border-primary outline-none w-full resize-none"
        />
      ) : (
        <p
          onClick={() => setEditingDesc(true)}
          className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mt-2 cursor-pointer hover:text-on-surface transition-colors group flex items-start gap-2"
        >
          {model.description || "Click to add a description…"}
          <Icon name="edit" size={14} className="opacity-0 group-hover:opacity-50 transition-opacity mt-1 shrink-0" />
        </p>
      )}
    </div>
  );
}
