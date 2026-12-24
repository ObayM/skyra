export { z } from "zod"

export const tool = (name: string, description: string, inputSchema: object, handler: unknown) => ({ name, description, inputSchema, handler })
