const azureBlobHostPattern = /^[a-z0-9]{3,24}\.blob\.core\.windows\.net$/;
const unrestrictedIpv4Range = '0.0.0.0-255.255.255.255';

export interface AzureBlobSasInfo {
  value: string;
  hostname: string;
  account: string;
  container: string;
  blobPath: string;
  sourceKey: string;
  sourceLabel: string;
  expiresAt: string;
  permissions: string;
  resource: string;
  protocolRestriction: string;
  ipRange?: string;
}

export class AzurePhotoSourceError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function invalid(code: string, message: string): never {
  throw new AzurePhotoSourceError(code, message);
}

function singleParameter(url: URL, name: string): string {
  const values = url.searchParams.getAll(name);
  if (values.length !== 1 || !values[0]) {
    invalid('AZURE_PHOTO_SAS_INVALID', `Azure SAS 参数 ${name} 缺失或重复。`);
  }
  return values[0];
}

export function isAzureBlobUrl(value: string): boolean {
  try {
    return new URL(value).hostname.toLowerCase().endsWith('.blob.core.windows.net');
  } catch {
    return false;
  }
}

export function inspectAzureBlobSas(value: string): AzureBlobSasInfo {
  const exactValue = value.trim();
  let url: URL;
  try {
    url = new URL(exactValue);
  } catch {
    invalid('AZURE_PHOTO_URL_INVALID', '请输入有效的 Azure Blob SAS URL。');
  }

  const hostname = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.port || !azureBlobHostPattern.test(hostname)) {
    invalid('AZURE_PHOTO_URL_INVALID', 'Azure 照片必须使用标准 *.blob.core.windows.net HTTPS URL。');
  }
  if (url.username || url.password || url.hash) {
    invalid('AZURE_PHOTO_URL_INVALID', 'Azure 照片 URL 不能包含用户名、密码或片段。');
  }

  const pathParts = url.pathname.split('/').filter(Boolean);
  if (pathParts.length < 2) {
    invalid('AZURE_PHOTO_BLOB_REQUIRED', 'Azure 照片 URL 必须指向具体容器中的 Blob。');
  }

  const expiryValue = singleParameter(url, 'se');
  const expiry = Date.parse(expiryValue);
  if (Number.isNaN(expiry)) {
    invalid('AZURE_PHOTO_EXPIRY_INVALID', 'Azure SAS 的到期时间无效。');
  }

  const account = hostname.slice(0, -'.blob.core.windows.net'.length);
  const container = pathParts[0];
  const blobPath = pathParts.slice(1).join('/');

  return {
    value: exactValue,
    hostname,
    account,
    container,
    blobPath,
    sourceKey: `${url.protocol}//${hostname}${url.pathname}`,
    sourceLabel: `${hostname}${url.pathname}`,
    expiresAt: new Date(expiry).toISOString(),
    permissions: singleParameter(url, 'sp'),
    resource: singleParameter(url, 'sr'),
    protocolRestriction: singleParameter(url, 'spr'),
    ipRange: url.searchParams.get('sip') || undefined,
  };
}

export function validateAzureBlobSas(value: string, now = Date.now()): AzureBlobSasInfo {
  const info = inspectAzureBlobSas(value);
  const url = new URL(info.value);
  singleParameter(url, 'sig');

  if (info.resource !== 'b') {
    invalid('AZURE_PHOTO_SCOPE_INVALID', 'Azure SAS 必须仅授权单个 Blob（sr=b）。');
  }
  if (info.permissions !== 'r') {
    invalid('AZURE_PHOTO_PERMISSIONS_INVALID', 'Azure SAS 只能包含读取权限（sp=r）。');
  }
  if (info.protocolRestriction !== 'https') {
    invalid('AZURE_PHOTO_PROTOCOL_INVALID', 'Azure SAS 必须限制为 HTTPS（spr=https）。');
  }
  if (Date.parse(info.expiresAt) <= now) {
    invalid('AZURE_PHOTO_EXPIRED', 'Azure SAS 已过期，请生成新的只读链接。');
  }
  if (info.ipRange && info.ipRange !== unrestrictedIpv4Range) {
    invalid('AZURE_PHOTO_IP_RESTRICTED', 'Azure SAS 的 IP 限制不适合公开摄影页面。');
  }
  if (url.searchParams.has('ss') || url.searchParams.has('srt')) {
    invalid('AZURE_PHOTO_SCOPE_INVALID', '摄影页面不接受账户级 Azure SAS。');
  }

  return info;
}

export function sameAzureBlobSource(left: string, right: string): boolean {
  try {
    return inspectAzureBlobSas(left).sourceKey === inspectAzureBlobSas(right).sourceKey;
  } catch {
    return false;
  }
}

export function azureSasDaysRemaining(expiresAt: string, now = Date.now()): number {
  return Math.ceil((Date.parse(expiresAt) - now) / (24 * 60 * 60 * 1000));
}
