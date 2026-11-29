//! Checks a chart export before anything is written: the webview is not a trust boundary, so
//! the format, size and contents are validated here rather than trusted.

use base64::Engine;
use base64::engine::general_purpose::STANDARD;

use super::model::{ChartExport, ChartExportFormat};
use crate::error::{Error, Result};
use crate::file_name::safe_stem;

/// Largest CSV or image accepted; a chart's rows are capped far below this.
const MAX_EXPORT_BYTES: usize = 32 * 1024 * 1024;
const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";

#[derive(Debug)]
pub struct PreparedExport {
    pub file_name: String,
    pub extension: &'static str,
    pub bytes: Vec<u8>,
}

pub fn prepare(export: &ChartExport) -> Result<PreparedExport> {
    let (extension, bytes) = match export.format {
        ChartExportFormat::Csv => ("csv", export.data.clone().into_bytes()),
        ChartExportFormat::Png => ("png", decode_png(&export.data)?),
    };
    if bytes.len() > MAX_EXPORT_BYTES {
        return Err(Error::msg("The chart is too large to export"));
    }
    let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S");
    Ok(PreparedExport {
        file_name: format!("{}-{stamp}.{extension}", safe_stem(&export.name, "chart")),
        extension,
        bytes,
    })
}

fn decode_png(data: &str) -> Result<Vec<u8>> {
    // The decoded size is at most 3/4 of the text, so reject before allocating for it.
    if data.len() > MAX_EXPORT_BYTES / 3 * 4 + 4 {
        return Err(Error::msg("The chart is too large to export"));
    }
    let bytes = STANDARD.decode(data).map_err(|_| Error::msg("The chart image is not valid"))?;
    if !bytes.starts_with(PNG_SIGNATURE) {
        return Err(Error::msg("The chart image is not a PNG"));
    }
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn export(format: ChartExportFormat, data: &str) -> ChartExport {
        ChartExport { name: "Sum of total by status".into(), format, data: data.into() }
    }

    #[test]
    fn csv_is_written_as_given_under_a_safe_name() {
        let file = prepare(&export(ChartExportFormat::Csv, "a,b\n1,2\n")).unwrap();
        assert_eq!(file.bytes, b"a,b\n1,2\n");
        assert_eq!(file.extension, "csv");
        assert!(file.file_name.starts_with("Sum-of-total-by-status-"), "{}", file.file_name);
        assert!(file.file_name.ends_with(".csv"));
    }

    #[test]
    fn png_must_decode_and_start_with_the_png_signature() {
        let png = STANDARD.encode([PNG_SIGNATURE, b"rest"].concat());
        assert_eq!(prepare(&export(ChartExportFormat::Png, &png)).unwrap().extension, "png");
        assert!(prepare(&export(ChartExportFormat::Png, "not base64!")).is_err());
        assert!(prepare(&export(ChartExportFormat::Png, &STANDARD.encode(b"<svg/>"))).is_err());
    }

    #[test]
    fn oversized_exports_are_refused() {
        assert!(prepare(&export(ChartExportFormat::Csv, &"x".repeat(MAX_EXPORT_BYTES + 1))).is_err());
        assert!(prepare(&export(ChartExportFormat::Png, &"A".repeat(MAX_EXPORT_BYTES * 2))).is_err());
    }
}
