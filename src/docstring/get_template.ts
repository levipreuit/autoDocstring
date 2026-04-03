import { readFileSync, existsSync } from "fs";
import * as os from "os";

export function getTemplate(docstringFormat: string): string {
    const fileName = docstringFormat + ".mustache";
    const filePath = __dirname + "/templates/" + fileName;

    // Default to docblockr
    if (!existsSync(filePath)) {
        return readFileSync(__dirname + "/templates/" + "docblockr.mustache", "utf8");
    }

    return readFileSync(filePath, "utf8");
}

// TODO: handle error case
export function getCustomTemplate(templateFilePath: string): string {
    const expanded = templateFilePath
        .replace(/^~/, os.homedir())
        .replace(/%([^%]+)%/g, (_, v: string) => process.env[v] ?? _)
        .replace(/\$([A-Z_][A-Z0-9_]*)/gi, (_, v: string) => process.env[v] ?? _);
    return readFileSync(expanded, "utf8");
}
