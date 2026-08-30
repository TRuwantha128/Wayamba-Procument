import { deliveryRepository } from "../repositories/deliveryRepository.js";
import { notificationService } from "./notificationService.js";
import { userRepository } from "../repositories/userRepository.js";
import { ApiError } from "../utils/apiError.js";
const hasPerm = (user, p) => (user.permissions || []).map((x) => x.toUpperCase()).includes(p);
const isSupplyBranch = (user) =>
  hasPerm(user, "VIEW_PROCUREMENT") || hasPerm(user, "MANAGE_QUOTATIONS") || hasPerm(user, "MANAGE_SUPPLIERS");
const isSubjectClerk = (user) => hasPerm(user, "MANAGE_DELIVERY");
const isFinance = (user) => hasPerm(user, "VIEW_REPORTS");
export const deliveryService = {
  async sendDeliveryLink(user, poId) {
    if (!isSupplyBranch(user) && !isSubjectClerk(user)) {
      throw new ApiError(403, "Access denied");
    }

    const po = await deliveryRepository.getPurchaseOrderById(poId);
    if (!po) throw new ApiError(404, "Purchase order not found");

    const confirmation = await deliveryRepository.createConfirmation(poId, po.job_id);

    const baseUrl = process.env.FRONTEND_URL || "http://localhost:5175";
    const requesters = await deliveryRepository.getRequestersByJobId(po.job_id);
    const supplyUsers = await userRepository.findByRole("SUPPLY_BRANCH");

    if (requesters.length > 0) {
      const requesterNames = requesters.map((r) => r.requester_name).join(", ");

      for (const requester of requesters) {
        const deliveryLink = `${baseUrl}/delivery-confirm/${confirmation.token}?rid=${requester.requester_id}`;

        await notificationService.notifyUsers([requester.requester_id], {
          eventType: "DELIVERY_CONFIRMATION_REQUESTED",
          subject: `Delivery confirmation required — ${po.po_number}`,
          message: `Please confirm delivery for PO ${po.po_number} (Job: ${po.job_number}). Use this link to confirm: ${deliveryLink}`,
        });
      }

      if (supplyUsers.length > 0) {
        const supplyLink = `${baseUrl}/delivery-confirm/${confirmation.token}`;
        await notificationService.notifyUsers(
          supplyUsers.map((u) => u.id),
          {
            eventType: "DELIVERY_LINK_GENERATED",
            subject: `Delivery link generated — ${po.po_number}`,
            message: `Delivery confirmation link for PO ${po.po_number} (Job: ${po.job_number}) has been sent to: ${requesterNames}. Link: ${supplyLink}`,
          }
        );
      }

      return {
        token: confirmation.token,
        poNumber: po.po_number,
        jobNumber: po.job_number,
        requestersSentTo: requesters.map((r) => ({
          name: r.requester_name,
          email: r.requester_email,
        })),
      };
    }

    if (supplyUsers.length > 0) {
      const deliveryLink = `${baseUrl}/delivery-confirm/${confirmation.token}`;
      await notificationService.notifyUsers(
        supplyUsers.map((u) => u.id),
        {
          eventType: "DELIVERY_LINK_GENERATED",
          subject: `Delivery link generated — ${po.po_number}`,
          message: `Delivery confirmation link for PO ${po.po_number} (Job: ${po.job_number}) generated. Warning: No requester found — share the link manually. Link: ${deliveryLink}`,
        }
      );
    }

    return {
      token: confirmation.token,
      poNumber: po.po_number,
      jobNumber: po.job_number,
      requestersSentTo: [],
    };
  },

  async getDeliveryConfirmationByToken(token, requesterId) {
    const confirmation = await deliveryRepository.getConfirmationByToken(token);
    if (!confirmation) throw new ApiError(404, "Invalid or expired delivery link");

    let items;

    if (requesterId) {
      const requesterItems = await deliveryRepository.getItemsByRequesterAndJob(
        confirmation.job_id,
        requesterId
      );
      items = requesterItems.map((i) => ({
        itemName: i.item_name,
        quantity: i.quantity,
        itemDescription: i.item_description || null,
        requestId: i.request_id,
        department: i.department,
      }));
    } else {
      const poItems =
        typeof confirmation.po_items === "string"
          ? JSON.parse(confirmation.po_items)
          : confirmation.po_items || [];
      items = poItems;
    }

    return {
      token: confirmation.token,
      tokenUsed: confirmation.token_used,
      status: confirmation.status,
      poNumber: confirmation.po_number,
      jobNumber: confirmation.job_number,
      supplierName: confirmation.supplier_name,
      deliveryLocation: confirmation.delivery_location,
      requestingOffice: confirmation.requesting_office,
      deliveryDeadline: confirmation.delivery_deadline,
      totalAmount: confirmation.total_amount,
      items,
    };
  },

  async submitDeliveryConfirmation(token, payload) {
    const confirmation = await deliveryRepository.getConfirmationByToken(token);
    if (!confirmation) throw new ApiError(404, "Invalid delivery link");
    if (confirmation.token_used) {
      throw new ApiError(400, "This delivery link has already been used");
    }

    const updated = await deliveryRepository.submitConfirmation(token, payload);
    if (!updated) throw new ApiError(400, "Failed to submit confirmation");

    const poItems =
      typeof confirmation.po_items === "string"
        ? JSON.parse(confirmation.po_items)
        : confirmation.po_items || [];

    const quantitiesDelivered = Array.isArray(payload.quantitiesDelivered) && payload.quantitiesDelivered.length > 0
      ? payload.quantitiesDelivered
      : poItems.map((item) => ({
          itemName: item.itemName || item.item_name || "Item",
          quantityOrdered: item.quantity || 1,
          quantityDelivered: Number(payload.quantityDelivered) || 0,
        }));

    const deliveryNote = await deliveryRepository.createDeliveryNoteWithOffice({
      confirmationId: updated.id,
      poId: confirmation.po_id,
      jobId: confirmation.job_id,
      supplierName: confirmation.supplier_name,
      department: confirmation.requesting_office,
      requestingOffice: confirmation.requesting_office,
      itemDetails: poItems.length > 0 ? poItems : quantitiesDelivered,
      quantitiesDelivered,
      deliveryDate: payload.deliveryDate,
      confirmedBy: payload.confirmedByName,
      remarks: payload.remarks,
    });

    const paymentVoucher = await deliveryRepository.createPaymentVoucher({
      jobId: confirmation.job_id,
      poId: confirmation.po_id,
      deliveryNoteId: deliveryNote.id,
      supplierName: confirmation.supplier_name,
      supplierCode: confirmation.supplier_code || null,
      invoiceReference: payload.invoiceReference || null,
      deliveryNoteReference: deliveryNote.note_number,
      poNumber: confirmation.po_number,
      jobNumber: confirmation.job_number,
      payableAmount: confirmation.total_amount,
      department: confirmation.requesting_office,
      generatedBy: payload.confirmedByName,
    });

    await deliveryRepository.updatePoStatus(
  confirmation.po_id,
  payload.acceptanceConfirmed ? "ACCEPTED" : "DELIVERED"
); 

    const supplyUsers = await userRepository.findByRole("SUPPLY_BRANCH");
    const clerkUsers = await userRepository.findByRole("SUBJECT_CLERK");

    if (supplyUsers.length > 0) {
      await notificationService.notifyUsers(
        supplyUsers.map((u) => u.id),
        {
          eventType: "DELIVERY_CONFIRMED",
          subject: `Delivery confirmed — ${confirmation.po_number}`,
          message: `Delivery for PO ${confirmation.po_number} (Job: ${confirmation.job_number}) confirmed by ${payload.confirmedByName}. Delivery Note: ${deliveryNote.note_number}. Payment Voucher: ${paymentVoucher.voucher_number}.`,
        }
      );
    }

    if (clerkUsers.length > 0) {
      await notificationService.notifyUsers(
        clerkUsers.map((u) => u.id),
        {
          eventType: "DELIVERY_CONFIRMED",
          subject: `Delivery confirmed — ${confirmation.po_number}`,
          message: `Delivery for PO ${confirmation.po_number} (Job: ${confirmation.job_number}) confirmed. Delivery Note: ${deliveryNote.note_number}. Payment Voucher: ${paymentVoucher.voucher_number} is ready for download.`,
        }
      );
    }

    const allAccepted = await deliveryRepository.allPOsAcceptedForJob(confirmation.job_id);

    if (allAccepted) {
      await deliveryRepository.updateRequestStatusesForJob(confirmation.job_id, "COMPLETED");
      if (supplyUsers.length > 0) {
        await notificationService.notifyUsers(
          supplyUsers.map((u) => u.id),
          {
            eventType: "ALL_DELIVERIES_ACCEPTED",
            subject: `All deliveries accepted — Job ${confirmation.job_number}`,
            message: `All purchase orders for Job ${confirmation.job_number} have been accepted. Payment vouchers are ready for processing.`,
          }
        );
      }

      const requesters = await deliveryRepository.getRequestersByJobId(confirmation.job_id);
      if (requesters.length > 0) {
        await notificationService.notifyUsers(
          requesters.map((r) => r.requester_id),
          {
            eventType: "ALL_DELIVERIES_ACCEPTED",
            subject: `All deliveries accepted — Job ${confirmation.job_number}`,
            message: `All items for Job ${confirmation.job_number} have been delivered and accepted.`,
          }
        );
      }
    }

    return {
      deliveryNoteId: deliveryNote.id,
      noteNumber: deliveryNote.note_number,
      voucherNumber: paymentVoucher.voucher_number,
      status: updated.status,
      allDeliveriesAccepted: allAccepted,
    };
  },

  async getDeliveryNoteByPo(user, poId) {
    if (!isSupplyBranch(user) && !isSubjectClerk(user) && !isFinance(user)) {
      throw new ApiError(403, "Access denied");
    }
    const note = await deliveryRepository.getDeliveryNoteByPoId(poId);
    if (!note) throw new ApiError(404, "Delivery note not found");

    const itemDetails =
      typeof note.item_details === "string"
        ? JSON.parse(note.item_details)
        : note.item_details || [];

    const quantitiesDelivered =
      typeof note.quantities_delivered === "string"
        ? JSON.parse(note.quantities_delivered)
        : note.quantities_delivered || [];

    return {
      noteNumber: note.note_number,
      poNumber: note.po_number,
      jobNumber: note.job_number,
      supplierName: note.supplier_name,
      department: note.department,
      requestingOffice: note.requesting_office,
      itemDetails,
      quantitiesDelivered,
      deliveryDate: note.delivery_date,
      confirmedBy: note.confirmed_by,
      remarks: note.remarks,
      generatedAt: note.generated_at,
    };
  },

  async getPaymentVoucherByPo(user, poId) {
    if (!isSupplyBranch(user) && !isSubjectClerk(user) && !isFinance(user)) {
      throw new ApiError(403, "Access denied");
    }
    const voucher = await deliveryRepository.getPaymentVoucherByPoId(poId);
    if (!voucher) throw new ApiError(404, "Payment voucher not found");
    return voucher;
  },

  async getPaymentVouchersByJob(user, jobId) {
    if (!isSupplyBranch(user) && !isSubjectClerk(user) && !isFinance(user)) {
      throw new ApiError(403, "Access denied");
    }
    return await deliveryRepository.getPaymentVouchersByJobId(jobId);
  },

async getPOsWithDeliveryStatus(user, jobId) {
   if (!isSupplyBranch(user) && !isSubjectClerk(user) && !isFinance(user)) {
      throw new ApiError(403, "Access denied");
    }
    const rows = await deliveryRepository.getPurchaseOrdersByJob(jobId);
    return rows.map((r) => {
      let status = r.status;
      if (
        status === "GENERATED" &&
        r.delivery_status === "PENDING" &&
        r.token_used === false
      ) {
        status = "DELIVERY_LINK_SENT";
      }
      return {
        poId: r.id,
        poNumber: r.po_number,
        supplierName: r.supplier_name,
        totalAmount: r.total_amount,
        status,
        deliveryStatus: r.delivery_status || "NOT_SENT",
        tokenUsed: r.token_used || false,
        deliveryToken: r.delivery_token || null,
        quantityDelivered: r.quantity_delivered,
        confirmedDeliveryDate: r.confirmed_delivery_date,
        confirmedByName: r.confirmed_by_name,
        acceptanceConfirmed: r.acceptance_confirmed,
        deliveryNoteNumber: r.delivery_note_number || null,
      };
    });
  },
};