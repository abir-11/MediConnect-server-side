import { Response } from "express";

export const sendPdf = (res: Response, filename: string, file: Buffer) => {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(file);
};
