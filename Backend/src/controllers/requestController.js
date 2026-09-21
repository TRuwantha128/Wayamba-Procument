import fs from "fs";
import path from "path";
import { requestService } from "../services/requestService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { requestRepository } from "../repositories/requestRepository.js";
import { ApiError } from "../utils/apiError.js";
import { FACULTIES } from "../utils/constants.js";

export const requestController = {
  create: asyncHandler(async (req, res) => {
    const request = await requestService.submitRequest(req.user, req.body);
    res.status(201).json(request);
  }),

  mine: asyncHandler(async (req, res) => {
    const requests = await requestService.myRequests(req.user.id);
    res.json(requests);
  }),

  assignedForChecker: asyncHandler(async (req, res) => {
    const requests = await requestService.checkerAssignedRequests(req.user.id);
    res.json(requests);
  }),

  approvedWithoutJobs: asyncHandler(async (req, res) => {
    const requests = await requestService.approvedRequestsWithoutJobs();
    res.json(requests);
  }),

  getById: asyncHandler(async (req, res) => {
    const request = await requestService.getRequest(Number(req.params.id), req.user);
    res.json(request);
  }),

  update: asyncHandler(async (req, res) => {
    const request = await requestService.modifyRequest(
      req.user,
      Number(req.params.id),
      req.body
    );
    res.json(request);
  }),

  uploadAttachments: asyncHandler(async (req, res) => {
    const saved = await requestService.addAttachments(
      req.user,
      Number(req.params.id),
      req.body.itemIndex,
      req.files || []
    );
    res.status(201).json({ data: saved });
  }),

  itemProgress: asyncHandler(async (req, res) => {
    res.json({ data: await requestService.itemProgress(req.user, Number(req.params.id)) });
  }),

  listAttachments: asyncHandler(async (req, res) => {
    const attachments = await requestService.listAttachments(req.user, Number(req.params.id));
    res.json({ data: attachments });
  }),

  downloadAttachment: asyncHandler(async (req, res) => {
    const attachment = await requestService.getAttachmentForDownload(
      req.user,
      Number(req.params.attachmentId)
    );

    if (!fs.existsSync(attachment.file_path)) {
      throw new ApiError(404, "File not found on server");
    }

    if (attachment.file_type) {
      res.setHeader("Content-Type", attachment.file_type);
    }

    const disposition = req.query.download === "1" ? "attachment" : "inline";
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${encodeURIComponent(attachment.original_name)}"`
    );

    res.sendFile(path.resolve(attachment.file_path));
  }),

  deleteAttachment: asyncHandler(async (req, res) => {
    await requestService.removeAttachment(
      req.user,
      Number(req.params.attachmentId)
    );
    res.json({ success: true });
  }),

  vcAllRequests: asyncHandler(async (req, res) => {
    const perms = req.user.permissions || [];
    const canViewAll  = perms.includes("VIEW_VC_MONITOR");
    const canViewOwn  = perms.includes("VIEW_OWN_MONITOR");
    const canViewMine = perms.includes("VIEW_MY_MONITOR");

    if (!canViewAll && !canViewOwn && !canViewMine) {
      throw new ApiError(403, "You don't have permission to view request monitoring");
    }

    const { adminRepository } = await import("../repositories/adminRepository.js");

    // Convert a faculty display name (as stored on users.faculty) into the
    // faculty code used on purchase_requests.faculty. Works for any faculty
    // that currently exists — nothing about a specific faculty is hardcoded.
    const nameToCode = (name) => {
      if (!name) return null;
      if (FACULTIES[name]) return name; // already a code
      const matched = Object.keys(FACULTIES).find((c) => FACULTIES[c].name === name);
      return matched || name;
    };

    let facultyScope = null;
    if (!canViewAll && canViewOwn) {
      facultyScope = nameToCode(req.user.faculty);
    }

    const departmentScope = [];
    const requesterScope  = (!canViewAll && !canViewOwn && canViewMine) ? req.user.id : null;

    const requests = await requestRepository.listAllForVC(facultyScope, requesterScope, departmentScope);

    const roles = await adminRepository.getAllRoles();
    const roleLabels = {};
    for (const r of roles) roleLabels[r.role_key] = r.display_name;

    // Faculty (+ department) options the current user may browse — always
    // read live from the faculties table, so any faculty/department an admin
    // adds later shows up immediately, even before any request exists for it.
    let facultiesList = [];
    if (canViewAll) {
      const allFaculties = await adminRepository.getAllFaculties();
      facultiesList = allFaculties.map((f) => ({
        code: nameToCode(f.name),
        name: f.name,
        departments: (f.departments || []).map((d) => d.name),
      }));
    } else if (canViewOwn && req.user.faculty) {
      const allFaculties = await adminRepository.getAllFaculties();
      const mine = allFaculties.find((f) => f.name === req.user.faculty);
      if (mine) {
        facultiesList = [{
          code: nameToCode(mine.name),
          name: mine.name,
          departments: (mine.departments || []).map((d) => d.name),
        }];
      }
    }

    res.json({ requests, roleLabels, facultiesList });
  }),
};