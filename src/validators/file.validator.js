const { z } = require("zod");

const uuidSchema = z.string().uuid("Must be a valid UUID");

const fileIdParamSchema = z.object({
  id: uuidSchema,
});

const uploadFileBodySchema = z.object({
  folderId: z.union([uuidSchema, z.literal("root")]).optional(),
});

const updateFileSchema = z.object({
  originalName: z
    .string()
    .trim()
    .min(1, "File name is required")
    .max(255, "File name is too long")
    .regex(/^[^/\\:*?"<>|]+$/, 'File name contains invalid characters (/ \\ : * ? " < > |)')
    .optional(),
  folderId: uuidSchema.nullable().optional(),
});

const listFilesQuerySchema = z.object({
  folderId: z.union([uuidSchema, z.literal("root")]).optional(),
  search: z.string().trim().max(255).optional(),
  category: z.enum(["IMAGE", "VIDEO", "PDF", "DOCUMENT", "OTHERS"]).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

module.exports = {
  fileIdParamSchema,
  uploadFileBodySchema,
  updateFileSchema,
  listFilesQuerySchema,
};
