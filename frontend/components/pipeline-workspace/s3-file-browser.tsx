"use client";

import React, { useState, useCallback, useEffect, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { apiClient } from "@/lib/api/client";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

// ── Types ────────────────────────────────────────────────────────────────────

interface S3BucketItem {
  name: string;
  creation_date: string | null;
}

interface S3ObjectItem {
  key: string;
  display_name: string;
  is_folder: boolean;
  size: number | null;
  last_modified: string | null;
  extension: string | null;
}

interface S3BrowseResponse {
  buckets: S3BucketItem[] | null;
  objects: S3ObjectItem[] | null;
  current_bucket: string | null;
  current_prefix: string;
  s3_url: string | null;
}

interface S3FileBrowserProps {
  credentialId: string;
  onSelect: (s3Url: string, bucket: string, prefix: string) => void;
  onClose: () => void;
  fileFilter?: string[]; // e.g. ["parquet", "csv", "json"]
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatFileSize(bytes: number | null): string {
  if (bytes === null || bytes === 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function getFileIcon(ext: string | null, isFolder: boolean): string {
  if (isFolder) return "folder";
  switch (ext) {
    case "parquet": return "table_chart";
    case "csv": return "grid_on";
    case "json": return "data_object";
    case "avro": return "schema";
    case "orc": return "storage";
    default: return "description";
  }
}

function getFileIconColor(ext: string | null, isFolder: boolean): string {
  if (isFolder) return "text-amber-500";
  switch (ext) {
    case "parquet": return "text-green-600";
    case "csv": return "text-blue-500";
    case "json": return "text-orange-500";
    default: return "text-gray-400";
  }
}

// ── Component ────────────────────────────────────────────────────────────────

export function S3FileBrowser({ credentialId, onSelect, onClose, fileFilter }: S3FileBrowserProps) {
  const projectId = useWorkspaceStore((s) => s.projectId);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [buckets, setBuckets] = useState<S3BucketItem[]>([]);
  const [objects, setObjects] = useState<S3ObjectItem[]>([]);
  const [currentBucket, setCurrentBucket] = useState<string | null>(null);
  const [currentPrefix, setCurrentPrefix] = useState("");
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

  // Browse S3
  const browse = useCallback(async (bucket: string | null, prefix: string = "") => {
    if (!projectId || !credentialId) return;
    setLoading(true);
    setError(null);
    setSelectedPath(null);

    try {
      const res = await apiClient.post<S3BrowseResponse>(
        `/pipeline-projects/${projectId}/credentials/${credentialId}/s3-browse`,
        { bucket, prefix, delimiter: "/" },
      );

      if (res.success && res.data) {
        if (res.data.buckets) {
          setBuckets(res.data.buckets);
          setObjects([]);
          setCurrentBucket(null);
          setCurrentPrefix("");
        } else if (res.data.objects) {
          setObjects(res.data.objects);
          setBuckets([]);
          setCurrentBucket(res.data.current_bucket ?? bucket);
          setCurrentPrefix(res.data.current_prefix ?? prefix);
        }
      } else {
        setError(res.message || "Failed to browse S3");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [projectId, credentialId]);

  // Initial load — list buckets
  useEffect(() => {
    browse(null);
  }, [browse]);

  // Navigate into a bucket
  const openBucket = useCallback((bucketName: string) => {
    browse(bucketName, "");
  }, [browse]);

  // Navigate into a folder
  const openFolder = useCallback((folderKey: string) => {
    if (currentBucket) {
      browse(currentBucket, folderKey);
    }
  }, [browse, currentBucket]);

  // Go back to parent
  const goUp = useCallback(() => {
    if (!currentBucket) return;
    if (!currentPrefix) {
      // Go back to bucket list
      browse(null);
      return;
    }
    // Go up one folder level
    const parts = currentPrefix.replace(/\/$/, "").split("/");
    parts.pop();
    const parentPrefix = parts.length > 0 ? parts.join("/") + "/" : "";
    browse(currentBucket, parentPrefix);
  }, [browse, currentBucket, currentPrefix]);

  // Select a file or folder
  const handleSelect = useCallback((item: S3ObjectItem) => {
    if (item.is_folder) {
      openFolder(item.key);
    } else {
      setSelectedPath(item.key);
    }
  }, [openFolder]);

  // Confirm selection
  const confirmSelection = useCallback(() => {
    if (!currentBucket) return;
    const prefix = selectedPath || currentPrefix;
    const s3Url = `s3://${currentBucket}/${prefix}`;
    onSelect(s3Url, currentBucket, prefix);
  }, [currentBucket, selectedPath, currentPrefix, onSelect]);

  // Select current folder
  const selectCurrentFolder = useCallback(() => {
    if (!currentBucket) return;
    const s3Url = `s3://${currentBucket}/${currentPrefix}`;
    onSelect(s3Url, currentBucket, currentPrefix);
  }, [currentBucket, currentPrefix, onSelect]);

  // Filter objects by file extension if filter is provided
  const filteredObjects = useMemo(() => {
    if (!fileFilter || fileFilter.length === 0) return objects;
    return objects.filter((obj) => {
      if (obj.is_folder) return true;
      if (!obj.extension) return false;
      return fileFilter.includes(obj.extension);
    });
  }, [objects, fileFilter]);

  // Build breadcrumb path
  const breadcrumbs = useMemo(() => {
    const crumbs: Array<{ label: string; bucket: string | null; prefix: string }> = [];
    crumbs.push({ label: "Buckets", bucket: null, prefix: "" });
    if (currentBucket) {
      crumbs.push({ label: currentBucket, bucket: currentBucket, prefix: "" });
      if (currentPrefix) {
        const parts = currentPrefix.replace(/\/$/, "").split("/");
        let accumulated = "";
        for (const part of parts) {
          accumulated += part + "/";
          crumbs.push({ label: part, bucket: currentBucket, prefix: accumulated });
        }
      }
    }
    return crumbs;
  }, [currentBucket, currentPrefix]);

  return (
    <div className="flex flex-col border border-blue-200 bg-white rounded-lg overflow-hidden shadow-sm max-h-[360px]">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 bg-blue-50 border-b border-blue-200 shrink-0">
        <div className="flex items-center gap-2">
          <Icon name="cloud" size={16} className="text-blue-600" />
          <span className="text-xs font-semibold text-blue-800 uppercase tracking-wider">S3 File Browser</span>
        </div>
        <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600">
          <Icon name="close" size={14} />
        </button>
      </div>

      {/* Breadcrumb navigation */}
      <div className="flex items-center gap-1 px-3 py-1.5 bg-gray-50 border-b border-gray-200 overflow-x-auto shrink-0">
        {currentBucket && (
          <button type="button" onClick={goUp} className="p-0.5 text-gray-500 hover:text-blue-600 shrink-0">
            <Icon name="arrow_back" size={14} />
          </button>
        )}
        {breadcrumbs.map((crumb, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <Icon name="chevron_right" size={12} className="text-gray-300 shrink-0" />}
            <button
              type="button"
              onClick={() => {
                if (crumb.bucket === null) browse(null);
                else browse(crumb.bucket, crumb.prefix);
              }}
              className={`text-xs px-1 py-0.5 rounded hover:bg-blue-100 transition-colors truncate max-w-[100px] ${
                idx === breadcrumbs.length - 1 ? "text-blue-700 font-medium" : "text-gray-600"
              }`}
              title={crumb.label}
            >
              {crumb.label}
            </button>
          </React.Fragment>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto min-h-[120px]">
        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center py-8 text-gray-400">
            <Icon name="hourglass_empty" size={18} className="animate-spin mr-2" />
            <span className="text-xs">Loading...</span>
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div className="m-3 flex items-center gap-2 px-3 py-2 bg-red-50 border border-red-200 rounded text-xs text-red-600">
            <Icon name="error" size={14} />
            <span>{error}</span>
          </div>
        )}

        {/* Bucket list */}
        {!loading && !error && buckets.length > 0 && (
          <div className="divide-y divide-gray-100">
            {buckets.map((bucket) => (
              <button
                key={bucket.name}
                type="button"
                onClick={() => openBucket(bucket.name)}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-blue-50 transition-colors"
              >
                <Icon name="inventory_2" size={16} className="text-blue-500 shrink-0" />
                <span className="text-sm text-gray-800 truncate flex-1">{bucket.name}</span>
                <Icon name="chevron_right" size={14} className="text-gray-300" />
              </button>
            ))}
          </div>
        )}

        {/* Object list */}
        {!loading && !error && currentBucket && filteredObjects.length > 0 && (
          <div className="divide-y divide-gray-100">
            {filteredObjects.map((obj) => (
              <button
                key={obj.key}
                type="button"
                onClick={() => handleSelect(obj)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                  selectedPath === obj.key
                    ? "bg-blue-100 border-l-2 border-blue-500"
                    : "hover:bg-gray-50"
                }`}
              >
                <Icon
                  name={getFileIcon(obj.extension, obj.is_folder)}
                  size={16}
                  className={`shrink-0 ${getFileIconColor(obj.extension, obj.is_folder)}`}
                />
                <span className="text-sm text-gray-800 truncate flex-1">{obj.display_name}</span>
                {!obj.is_folder && obj.size !== null && (
                  <span className="text-[10px] text-gray-400 shrink-0">{formatFileSize(obj.size)}</span>
                )}
                {obj.is_folder && (
                  <Icon name="chevron_right" size={14} className="text-gray-300 shrink-0" />
                )}
              </button>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && currentBucket && filteredObjects.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-gray-400">
            <Icon name="folder_open" size={24} />
            <span className="text-xs mt-1">No files found</span>
          </div>
        )}
      </div>

      {/* Footer with selection actions */}
      <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border-t border-gray-200 shrink-0">
        <div className="text-[10px] text-gray-500 truncate max-w-[60%]">
          {selectedPath
            ? `s3://${currentBucket}/${selectedPath}`
            : currentBucket
              ? `s3://${currentBucket}/${currentPrefix}`
              : "Select a file or folder"
          }
        </div>
        <div className="flex items-center gap-1.5">
          {currentBucket && !selectedPath && (
            <button
              type="button"
              onClick={selectCurrentFolder}
              className="px-2.5 py-1 text-xs font-medium text-blue-600 border border-blue-300 rounded hover:bg-blue-50 transition-colors"
            >
              Use Folder
            </button>
          )}
          {selectedPath && (
            <button
              type="button"
              onClick={confirmSelection}
              className="px-2.5 py-1 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors"
            >
              Select File
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
