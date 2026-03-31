// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License.
// Code borrowed from https://github.com/microsoft/vscode-python

import { basename as pathBasename, sep as pathSep } from "path";
import { extensionRoot, debug } from "./constants";

interface StackFrame {
    filename: string | null;
    lineno: number | null;
    colno: number | null;
    callSite: string;
}

const FRAME_RE = /^\s*at\s+(?:(.+?)\s+\()?(.*):(\d+):(\d+)\)?\s*$/;

function parseStack(ex: Error): StackFrame[] {
    const lines = (ex.stack ?? "").split("\n");
    const frames: StackFrame[] = [];
    for (const line of lines) {
        const m = FRAME_RE.exec(line);
        if (!m) {
            if (/^\s*at\s+<anonymous>/.test(line)) {
                frames.push({ filename: null, lineno: null, colno: null, callSite: "" });
            }
            continue;
        }
        frames.push({
            filename: m[2] ?? null,
            lineno: m[3] != null ? parseInt(m[3], 10) : null,
            colno: m[4] != null ? parseInt(m[4], 10) : null,
            callSite: m[1] ?? "",
        });
    }
    return frames;
}

export function getStackTrace(ex: Error): string {
    // We aren't showing the error message (ex.message) since it might
    // contain PII.
    let trace = "\t";
    for (const frame of parseStack(ex)) {
        let filename = frame.filename;
        if (filename) {
            if (!debug && !isExtensionFile(filename)) {
                continue;
            }
            filename = sanitizeFilename(filename);
            trace += `\n\tat ${sanitizeCallSite(frame.callSite)} ${filename}:${frame.lineno}:${frame.colno}`;
        } else {
            trace += "\n\tat <anonymous>";
        }
    }
    // Ensure we always use `/` as path separators.
    // This way stack traces (with relative paths) coming from different OS will always look the same.
    return trace.trim().replace(/\\/g, "/");
}

function isExtensionFile(filename: string): boolean {
    const extensionPath = extensionRoot.path;
    if (!extensionPath) {
        return true;
    }
    return filename.startsWith(extensionPath);
}

function sanitizeFilename(filename: string): string {
    const extensionPath = extensionRoot.path;
    if (!extensionPath) {
        return "<hidden_no_extension_root>";
    }
    if (filename.startsWith(extensionPath)) {
        filename = `<autoDocstring>${filename.substring(extensionPath.length)}`;
    } else {
        // We don't really care about files outside our extension.
        filename = `<hidden>${pathSep}${pathBasename(filename)}`;
    }
    return filename;
}

function sanitizeName(name: string): string {
    if (name.indexOf("/") === -1 && name.indexOf("\\") === -1) {
        return name;
    } else {
        return "<hidden>";
    }
}

function sanitizeCallSite(callSite: string): string {
    return callSite.split(".").map(sanitizeName).join(".");
}
