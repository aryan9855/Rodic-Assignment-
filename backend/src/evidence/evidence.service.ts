import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { getDb } from '../db';
import { GrievancesService } from '../grievances/grievances.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth.service';
import * as crypto from 'crypto';

const PdfPrinter = require('pdfmake');

@Injectable()
export class EvidenceService {
  constructor(
    private readonly grievancesService: GrievancesService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * S10: Generate Dispute-Ready Evidence Pack PDF
   * Zero internal notes/internal data guaranteed.
   */
  async generateEvidencePack(grievanceId: number, user: AuthUser): Promise<Buffer> {
    const db = getDb();
    const grievance = await this.grievancesService.findOne(grievanceId, user);

    // Fetch public audit logs only
    const auditLogs = await this.auditService.getForGrievance(grievanceId, true);

    // Fetch deadline explanation
    const deadlineExpl = await this.grievancesService.getDeadlineExplainer(grievanceId, user);

    // Fetch escalations
    const escalations = await db('escalations')
      .where('grievance_id', grievanceId)
      .orderBy('escalated_at', 'asc');

    // Get the latest audit row hash for tamper-evident verification code
    const latestAudit = auditLogs.length > 0 ? auditLogs[auditLogs.length - 1] : null;
    const auditHash = latestAudit?.row_hash || '0000000000000000000000000000000000000000000000000000000000000000';
    const verificationCode = crypto
      .createHash('sha256')
      .update(`${grievance.grv_number}|${auditHash}`)
      .digest('hex')
      .slice(0, 16)
      .toUpperCase();

    // Build PDF content
    const printer = new PdfPrinter({
      Helvetica: {
        normal: 'Helvetica',
        bold: 'Helvetica-Bold',
        italics: 'Helvetica-Oblique',
        bolditalics: 'Helvetica-BoldOblique',
      },
    });

    const docDefinition: any = {
      defaultStyle: { font: 'Helvetica' },
      content: [
        { text: 'GOVERNMENT OF INDIA - MINISTRY OF ROAD TRANSPORT & HIGHWAYS', style: 'header', alignment: 'center' },
        { text: 'DISPUTE-READY GRIEVANCE EVIDENCE PACK', style: 'subHeader', alignment: 'center', margin: [0, 5, 0, 15] },
        {
          table: {
            widths: ['30%', '70%'],
            body: [
              ['Grievance Number', { text: grievance.grv_number, bold: true }],
              ['Status', grievance.status],
              ['Current Level', `Level ${grievance.level}`],
              ['Contractor Company', grievance.company_name || 'N/A'],
              ['Package', `${grievance.package_code} - ${grievance.package_name}`],
              ['Category', grievance.category_name],
              ['Subject', grievance.subject],
              ['Amount Claimed', grievance.amount_inr ? `INR ${Number(grievance.amount_inr).toLocaleString('en-IN')}` : 'N/A'],
              ['Contract Reference', grievance.reference_number || 'N/A'],
              ['Submission Date (IST)', new Date(grievance.submitted_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })],
              ['Effective Start Date (IST)', new Date(grievance.effective_start).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })],
              ['Original Deadline (IST)', new Date(grievance.original_deadline).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })],
              ['Final Current Deadline (IST)', new Date(grievance.current_deadline).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })],
            ],
          },
          margin: [0, 0, 0, 15],
        },
        { text: '1. Official Description', style: 'sectionHeader' },
        { text: grievance.description, margin: [0, 0, 0, 15] },
        { text: '2. Resolution Reply', style: 'sectionHeader' },
        { text: grievance.resolution_reply || 'No resolution reply recorded.', margin: [0, 0, 0, 15] },
        { text: '3. Escalation History', style: 'sectionHeader' },
        escalations.length === 0
          ? { text: 'No escalations occurred.', margin: [0, 0, 0, 15] }
          : {
              table: {
                widths: ['20%', '20%', '30%', '30%'],
                body: [
                  ['From Level', 'To Level', 'Escalated At (IST)', 'Reason'],
                  ...escalations.map((e: any) => [
                    `Level ${e.from_level}`,
                    `Level ${e.to_level}`,
                    new Date(e.escalated_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
                    e.reason || 'SLA Expiration',
                  ]),
                ],
              },
              margin: [0, 0, 0, 15],
            },
        { text: '4. Public Timeline & Tamper-Evident Audit Trail', style: 'sectionHeader' },
        {
          table: {
            widths: ['25%', '25%', '25%', '25%'],
            body: [
              ['Action', 'Performed By', 'Timestamp (IST)', 'Chain Hash (Prefix)'],
              ...auditLogs.map((a: any) => [
                a.action,
                a.performer_name || 'System Auto',
                new Date(a.performed_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
                (a.row_hash || '').slice(0, 12) + '...',
              ]),
            ],
          },
          margin: [0, 0, 0, 15],
        },
        { text: '5. Working-Day SLA Deadline Breakdown (IST)', style: 'sectionHeader' },
        {
          table: {
            widths: ['25%', '20%', '20%', '35%'],
            body: [
              ['IST Date', 'Classification', 'Working Day #', 'Reason / Note'],
              ...deadlineExpl.days.map((d: any) => [
                d.date,
                d.type,
                d.workingDayNumber !== undefined ? String(d.workingDayNumber) : '-',
                d.reason || 'Counted working day',
              ]),
            ],
          },
          margin: [0, 0, 0, 15],
        },
      ],
      footer: (currentPage: number, pageCount: number) => ({
        columns: [
          { text: `Page ${currentPage} of ${pageCount}`, alignment: 'left', margin: [40, 0, 0, 0], fontSize: 8 },
          {
            text: `Audit Chain Hash: ${auditHash.slice(0, 24)}... | Verification Code: ${verificationCode}`,
            alignment: 'right',
            margin: [0, 0, 40, 0],
            fontSize: 8,
          },
        ],
      }),
      styles: {
        header: { fontSize: 13, bold: true, color: '#1E3A8A' },
        subHeader: { fontSize: 11, bold: true, color: '#4B5563' },
        sectionHeader: { fontSize: 11, bold: true, color: '#1F2937', margin: [0, 10, 0, 5] },
      },
    };

    return new Promise((resolve, reject) => {
      const pdfDoc = printer.createPdfKitDocument(docDefinition);
      const chunks: Buffer[] = [];
      pdfDoc.on('data', (chunk: Buffer) => chunks.push(chunk));
      pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
      pdfDoc.on('error', (err: any) => reject(err));
      pdfDoc.end();
    });
  }

  /**
   * S10: Acknowledgement Letter PDF
   */
  async generateAckLetter(grievanceId: number, user: AuthUser): Promise<Buffer> {
    const grievance = await this.grievancesService.findOne(grievanceId, user);

    const printer = new PdfPrinter({
      Helvetica: {
        normal: 'Helvetica',
        bold: 'Helvetica-Bold',
        italics: 'Helvetica-Oblique',
        bolditalics: 'Helvetica-BoldOblique',
      },
    });

    const docDefinition: any = {
      defaultStyle: { font: 'Helvetica' },
      content: [
        { text: 'NATIONAL HIGHWAYS PROJECT MONITORING CELL', style: 'header', alignment: 'center' },
        { text: 'OFFICIAL GRIEVANCE ACKNOWLEDGEMENT LETTER', style: 'subHeader', alignment: 'center', margin: [0, 5, 0, 20] },
        { text: `Date: ${new Date(grievance.submitted_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}`, alignment: 'right', margin: [0, 0, 0, 10] },
        { text: `To,\n${grievance.company_name}\nContractor Reference: ${grievance.reference_number || 'N/A'}\n`, margin: [0, 0, 0, 15] },
        { text: `Subject: Formal Acknowledgement of Grievance ${grievance.grv_number}`, bold: true, margin: [0, 0, 0, 10] },
        {
          text: `Dear Sir/Madam,\n\nThis is to formally acknowledge the receipt of your grievance registered under tracking reference ${grievance.grv_number} for package ${grievance.package_code} regarding "${grievance.subject}".\n\nThe grievance has been routed into the statutory Working-Day Grievance Redressal Mechanism with the following SLA parameters:\n`,
          margin: [0, 0, 0, 10],
        },
        {
          table: {
            widths: ['40%', '60%'],
            body: [
              ['Grievance ID', grievance.grv_number],
              ['Category', grievance.category_name],
              ['Effective Start Date (IST)', new Date(grievance.effective_start).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })],
              ['Current Level', `Level ${grievance.level}`],
              ['Statutory Resolution Deadline (IST)', new Date(grievance.current_deadline).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })],
            ],
          },
          margin: [0, 0, 0, 15],
        },
        {
          text: 'If the grievance is not redressed within the designated SLA deadline, it will automatically escalate to the next seniority tier in accordance with Ministry guidelines.\n\nYours faithfully,\nExecutive Secretariat\nNational Highways Grievance Cell',
          margin: [0, 0, 0, 20],
        },
      ],
      styles: {
        header: { fontSize: 13, bold: true, color: '#111827' },
        subHeader: { fontSize: 10, bold: true, color: '#4B5563' },
      },
    };

    return new Promise((resolve, reject) => {
      const pdfDoc = printer.createPdfKitDocument(docDefinition);
      const chunks: Buffer[] = [];
      pdfDoc.on('data', (chunk: Buffer) => chunks.push(chunk));
      pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
      pdfDoc.on('error', (err: any) => reject(err));
      pdfDoc.end();
    });
  }
}
