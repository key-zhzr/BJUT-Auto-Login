#[derive(
    Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize,
)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Level {
    Debug,
    Info,
    Warning,
    Error,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Outcome {
    Success,
}

impl Level {
    pub(crate) fn as_str(self) -> &'static str {
        match self {
            Self::Debug => "debug",
            Self::Info => "info",
            Self::Warning => "warning",
            Self::Error => "error",
        }
    }
}

pub(crate) fn normalize(raw: &str) -> (Level, Option<Outcome>) {
    match raw.trim().to_ascii_lowercase().as_str() {
        "debug" | "trace" => (Level::Debug, None),
        "success" | "info:success" => (Level::Info, Some(Outcome::Success)),
        "warn" | "warning" => (Level::Warning, None),
        "err" | "error" | "fatal" | "crit" | "alert" | "emerg" => (Level::Error, None),
        _ => (Level::Info, None),
    }
}

pub(crate) fn journal_field(level: Level, outcome: Option<Outcome>) -> &'static str {
    if level == Level::Info && outcome == Some(Outcome::Success) {
        "info:success"
    } else {
        level.as_str()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn old_journal_levels_keep_their_meaning() {
        let (level, outcome) = normalize("success");
        assert_eq!(level, Level::Info);
        assert_eq!(normalize(journal_field(level, outcome)), (level, outcome));
        let threshold = normalize("warn").0;
        assert!(level < threshold);
        for spelling in ["warning", "err", "crit", "alert", "emerg"] {
            assert!(normalize(spelling).0 >= threshold);
        }
        assert_eq!(normalize("trace").0, Level::Debug);
        assert_eq!(normalize("notice").0, Level::Info);
    }
}
