"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { mockGeneratedSQL } from "@/lib/pipeline-workspace/mock-data";

interface FileNode {
  name: string;
  type: "file" | "folder";
  language?: "sql" | "python" | "yaml";
  children?: FileNode[];
  content?: string;
}

const mockFileTree: FileNode[] = [
  {
    name: "models",
    type: "folder",
    children: [
      {
        name: "staging",
        type: "folder",
        children: [
          { name: "stg_users.sql", type: "file", language: "sql", content: "-- Staging model: users\nSELECT\n    id,\n    email,\n    full_name,\n    phone,\n    created_at,\n    status,\n    country_code\nFROM {{ source('production_db', 'users') }}" },
          { name: "stg_orders.sql", type: "file", language: "sql", content: "-- Staging model: orders\nSELECT\n    order_id,\n    user_id,\n    amount,\n    currency,\n    status,\n    ordered_at,\n    COALESCE(shipping_address, 'N/A') AS shipping_address\nFROM {{ source('production_db', 'orders') }}" },
        ],
      },
      {
        name: "marts",
        type: "folder",
        children: [
          { name: "dim_customers.sql", type: "file", language: "sql", content: mockGeneratedSQL },
        ],
      },
    ],
  },
  {
    name: "tests",
    type: "folder",
    children: [
      { name: "test_not_null_customer_id.sql", type: "file", language: "sql", content: "SELECT customer_id\nFROM {{ ref('dim_customers') }}\nWHERE customer_id IS NULL" },
      { name: "test_unique_email_hash.sql", type: "file", language: "sql", content: "SELECT email_hash, COUNT(*)\nFROM {{ ref('dim_customers') }}\nGROUP BY email_hash\nHAVING COUNT(*) > 1" },
    ],
  },
  {
    name: "dbt_project.yml",
    type: "file",
    language: "yaml",
    content: "name: 'customer_etl_pipeline'\nversion: '1.0.0'\nconfig-version: 2\n\nmodel-paths: ['models']\ntest-paths: ['tests']\n\nmodels:\n  customer_etl_pipeline:\n    marts:\n      +materialized: table\n      +schema: marts\n    staging:\n      +materialized: view\n      +schema: staging",
  },
];

export function FileTreeView() {
  const [selectedFile, setSelectedFile] = useState<FileNode | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set(["models", "models/staging", "models/marts"]));

  const toggleFolder = (path: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* File tree sidebar */}
      <div className="w-56 border-r border-outline-variant bg-surface-container-low overflow-y-auto shrink-0">
        <div className="px-3 py-2 border-b border-outline-variant">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            Pipeline Files
          </span>
        </div>
        <div className="py-1">
          {mockFileTree.map((node) => (
            <FileTreeNode
              key={node.name}
              node={node}
              path={node.name}
              depth={0}
              expandedFolders={expandedFolders}
              toggleFolder={toggleFolder}
              selectedFile={selectedFile}
              onSelectFile={setSelectedFile}
            />
          ))}
        </div>
      </div>

      {/* File content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {selectedFile ? (
          <>
            <div className="flex items-center gap-2 px-4 py-2 border-b border-outline-variant bg-surface-container-lowest">
              <Icon name={selectedFile.language === "sql" ? "code" : selectedFile.language === "python" ? "terminal" : "description"} size={14} className="text-on-surface-variant" />
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">{selectedFile.name}</span>
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto">{selectedFile.language?.toUpperCase()}</span>
            </div>
            <pre className="flex-1 overflow-auto p-4 text-sm font-mono text-on-surface bg-surface-container-lowest whitespace-pre leading-relaxed">
              {selectedFile.content}
            </pre>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <Icon name="description" size={48} className="text-on-surface-variant/30 mx-auto mb-2" />
              <p className="text-sm text-on-surface-variant">Select a file to view its contents</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FileTreeNode({ node, path, depth, expandedFolders, toggleFolder, selectedFile, onSelectFile }: {
  node: FileNode;
  path: string;
  depth: number;
  expandedFolders: Set<string>;
  toggleFolder: (path: string) => void;
  selectedFile: FileNode | null;
  onSelectFile: (file: FileNode) => void;
}) {
  const isExpanded = expandedFolders.has(path);
  const isSelected = selectedFile === node;

  if (node.type === "folder") {
    return (
      <div>
        <button
          type="button"
          onClick={() => toggleFolder(path)}
          className="flex items-center gap-1.5 w-full px-2 py-1 hover:bg-surface-container-high transition-colors"
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
        >
          <Icon name={isExpanded ? "expand_more" : "chevron_right"} size={14} className="text-on-surface-variant" />
          <Icon name={isExpanded ? "folder_open" : "folder"} size={14} className="text-secondary" />
          <span className="text-sm text-on-surface truncate">{node.name}</span>
        </button>
        {isExpanded && node.children?.map((child) => (
          <FileTreeNode
            key={child.name}
            node={child}
            path={`${path}/${child.name}`}
            depth={depth + 1}
            expandedFolders={expandedFolders}
            toggleFolder={toggleFolder}
            selectedFile={selectedFile}
            onSelectFile={onSelectFile}
          />
        ))}
      </div>
    );
  }

  const langIcon = node.language === "sql" ? "code" : node.language === "python" ? "terminal" : "description";

  return (
    <button
      type="button"
      onClick={() => onSelectFile(node)}
      className={`flex items-center gap-1.5 w-full px-2 py-1 transition-colors ${
        isSelected ? "bg-primary-container/30 text-primary" : "hover:bg-surface-container-high text-on-surface"
      }`}
      style={{ paddingLeft: `${depth * 12 + 8}px` }}
    >
      <Icon name={langIcon} size={14} className={isSelected ? "text-primary" : "text-on-surface-variant"} />
      <span className="text-sm truncate">{node.name}</span>
    </button>
  );
}
