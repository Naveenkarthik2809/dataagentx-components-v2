"use client";

import {
  SiMysql,
  SiPostgresql,
  SiMongodb,
  SiSnowflake,
  SiApachekafka,
  SiSalesforce,
  SiHubspot,
  SiStripe,
  SiGooglesheets,
  SiQuickbooks,
} from "react-icons/si";
import {
  FaAws,
  FaGoogle,
  FaMicrosoft,
  FaDatabase,
  FaServer,
} from "react-icons/fa";
import { VscJson } from "react-icons/vsc";
import { BsFiletypeXlsx, BsCloudArrowUp } from "react-icons/bs";

interface ConnectorIconProps {
  connectorName: string;
  size?: number;
  className?: string;
}

const iconMap: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  mysql: SiMysql,
  postgresql: SiPostgresql,
  "microsoft sql server": FaMicrosoft,
  "oracle database": FaDatabase,
  mongodb: SiMongodb,
  snowflake: SiSnowflake,
  "google bigquery": FaGoogle,
  "amazon redshift": FaAws,
  "azure synapse analytics": FaMicrosoft,
  "amazon s3": FaAws,
  "google cloud storage": FaGoogle,
  "azure blob storage": BsCloudArrowUp,
  "apache kafka": SiApachekafka,
  "amazon kinesis": FaAws,
  salesforce: SiSalesforce,
  "google analytics": FaGoogle,
  hubspot: SiHubspot,
  stripe: SiStripe,
  "google sheets": SiGooglesheets,
  "microsoft excel": BsFiletypeXlsx,
  "rest api": VscJson,
  quickbooks: SiQuickbooks,
  sftp: FaServer,
};

export function ConnectorIcon({ connectorName, size = 20, className = "" }: ConnectorIconProps) {
  const key = connectorName.toLowerCase();
  const IconComponent = iconMap[key];

  if (IconComponent) {
    return <IconComponent size={size} className={className} />;
  }

  // Fallback: show first 2 letters
  return (
    <span
      className={`inline-flex items-center justify-center font-headline font-bold uppercase leading-none ${className}`}
      style={{ fontSize: size * 0.5, width: size, height: size }}
    >
      {connectorName.slice(0, 2)}
    </span>
  );
}
