const { z } = require("zod");

const uuidSchema = z.string().uuid("Must be a valid UUID");

const createFolderSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Folder name is required")
    .max(255, "Folder name is too long")
    .regex(/^[^/\\:*?"<>|]+$/, 'Folder name contains invalid characters (/ \\ : * ? " < > |)'),
  parentFolderId: uuidSchema.nullable().optional(),
});

const updateFolderSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Folder name is required")
    .max(255, "Folder name is too long")
    .regex(/^[^/\\:*?"<>|]+$/, 'Folder name contains invalid characters (/ \\ : * ? " < > |)')
    .optional(),
  parentFolderId: uuidSchema.nullable().optional(),
});

const folderIdParamSchema = z.object({
  id: uuidSchema,
});

const listFoldersQuerySchema = z.object({
  // Query strings arrive as strings; use the literal "root" to mean top-level.
  parentFolderId: z.union([uuidSchema, z.literal("root")]).optional(),
});

module.exports = {
  createFolderSchema,
  updateFolderSchema,
  folderIdParamSchema,
  listFoldersQuerySchema,
};
