export interface DriveDocSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface GoogleDocDetail {
  documentId: string;
  title: string;
  text: string;
  endIndex: number;
  webViewLink?: string;
}

export class GoogleAuthExpiredError extends Error {
  constructor(message = "Your Google session expired. Please sign in again.") {
    super(message);
    this.name = "GoogleAuthExpiredError";
  }
}

async function googleFetchJson<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers || {}),
    },
  });

  if (resp.status === 401) {
    throw new GoogleAuthExpiredError();
  }

  const rawText = await resp.text();
  let json: Record<string, any> | null = null;
  try {
    json = rawText ? (JSON.parse(rawText) as Record<string, any>) : null;
  } catch {
    json = null;
  }

  if (!resp.ok) {
    const errMsg =
      json?.error?.message ||
      (typeof json?.error === "string" ? json.error : null) ||
      `Google API request failed (${resp.status}).`;
    throw new Error(errMsg);
  }

  return (json ?? {}) as T;
}

function escapeDriveQuery(input: string): string {
  return input.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export async function listGoogleDocs(token: string, search = ""): Promise<DriveDocSummary[]> {
  const baseQuery = "mimeType='application/vnd.google-apps.document' and trashed=false";
  const trimmed = search.trim();
  const q = trimmed ? `${baseQuery} and name contains '${escapeDriveQuery(trimmed)}'` : baseQuery;

  const params = new URLSearchParams({
    q,
    fields: "files(id,name,modifiedTime,webViewLink)",
    orderBy: "modifiedTime desc",
    pageSize: "50",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });

  const data = await googleFetchJson<{ files?: DriveDocSummary[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    token
  );
  return Array.isArray(data.files) ? data.files : [];
}

function extractTextFromElements(elements: Array<Record<string, any>> | undefined): string {
  if (!Array.isArray(elements)) return "";
  const chunks: string[] = [];

  for (const el of elements) {
    if (el.paragraph?.elements) {
      let line = "";
      for (const pe of el.paragraph.elements) {
        if (typeof pe.textRun?.content === "string") {
          line += pe.textRun.content;
        }
      }
      chunks.push(line);
    } else if (el.table?.tableRows) {
      for (const row of el.table.tableRows) {
        const cellTexts: string[] = [];
        for (const cell of row.tableCells || []) {
          cellTexts.push(extractTextFromElements(cell.content).trim());
        }
        chunks.push(cellTexts.join("\t") + "\n");
      }
    }
  }

  return chunks.join("");
}

export async function getGoogleDoc(
  token: string,
  documentId: string,
  webViewLink?: string
): Promise<GoogleDocDetail> {
  const doc = await googleFetchJson<Record<string, any>>(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`,
    token
  );

  const content = Array.isArray(doc.body?.content) ? doc.body.content : [];
  const lastElement = content[content.length - 1];
  const endIndex = typeof lastElement?.endIndex === "number" ? lastElement.endIndex : 1;
  const extracted = extractTextFromElements(content);
  const cleaned = extracted.endsWith("\n") ? extracted.slice(0, -1) : extracted;

  return {
    documentId: String(doc.documentId || documentId),
    title: String(doc.title || "Untitled Document"),
    text: cleaned,
    endIndex,
    webViewLink: webViewLink || `https://docs.google.com/document/d/${encodeURIComponent(documentId)}/edit`,
  };
}

export async function createGoogleDoc(
  token: string,
  title: string,
  initialText = ""
): Promise<GoogleDocDetail> {
  const created = await googleFetchJson<Record<string, any>>(
    "https://docs.googleapis.com/v1/documents",
    token,
    {
      method: "POST",
      body: JSON.stringify({ title: title.trim() || "Untitled SnowPilot Doc" }),
    }
  );

  const documentId = String(created.documentId || "");
  if (!documentId) {
    throw new Error("Google Docs did not return a document ID.");
  }

  if (initialText.trim()) {
    await googleFetchJson(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
      token,
      {
        method: "POST",
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: initialText,
              },
            },
          ],
        }),
      }
    );
  }

  return getGoogleDoc(token, documentId);
}

export async function updateGoogleDocContent(
  token: string,
  documentId: string,
  newText: string,
  currentEndIndex: number
): Promise<GoogleDocDetail> {
  const requests: Array<Record<string, unknown>> = [];

  if (currentEndIndex > 2) {
    requests.push({
      deleteContentRange: {
        range: {
          startIndex: 1,
          endIndex: currentEndIndex - 1,
        },
      },
    });
  }

  if (newText.length > 0) {
    requests.push({
      insertText: {
        location: { index: 1 },
        text: newText,
      },
    });
  }

  if (requests.length > 0) {
    await googleFetchJson(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
      token,
      {
        method: "POST",
        body: JSON.stringify({ requests }),
      }
    );
  }

  return getGoogleDoc(token, documentId);
}

export async function trashGoogleDoc(token: string, documentId: string): Promise<void> {
  await googleFetchJson(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(documentId)}?supportsAllDrives=true`,
    token,
    {
      method: "PATCH",
      body: JSON.stringify({ trashed: true }),
    }
  );
}
