import api from "./client";

/**
 * Uploads one batch of supporting documents against a request.
 * itemIndex is the 0-based item position, or null for documents that
 * belong to the request as a whole.
 */
export const uploadRequestAttachments = (requestId, files, itemIndex = null) => {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  if (itemIndex !== null && itemIndex !== undefined) {
    formData.append("itemIndex", String(itemIndex));
  }

  return api.post(`/requests/${requestId}/attachments`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
};

export const getRequestAttachments = (requestId) =>
  api.get(`/requests/${requestId}/attachments`);

export const fetchAttachmentBlob = (attachmentId, forceDownload = false) =>
  api.get(
    `/requests/attachments/${attachmentId}/download${forceDownload ? "?download=1" : ""}`,
    { responseType: "blob" }
  );

export const deleteRequestAttachment = (attachmentId) =>
  api.delete(`/requests/attachments/${attachmentId}`);

/**
 * Uploads every staged file for a request in one go.
 * `itemFiles` is an array indexed the same way as the items array;
 * `requestFiles` are the request-level documents.
 * Returns nothing — failures are surfaced by throwing.
 */
export const uploadAllAttachments = async (requestId, itemFiles = [], requestFiles = []) => {
  for (let index = 0; index < itemFiles.length; index += 1) {
    const files = itemFiles[index];
    if (files && files.length > 0) {
      await uploadRequestAttachments(requestId, files, index);
    }
  }

  if (requestFiles && requestFiles.length > 0) {
    await uploadRequestAttachments(requestId, requestFiles, null);
  }
};
