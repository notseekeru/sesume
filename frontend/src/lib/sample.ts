export const SAMPLE_NAME = "Sample resume";

export const SAMPLE_RESUME = String.raw`\documentclass[10pt,letterpaper]{article}
\usepackage[margin=0.75in]{geometry}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\usepackage{enumitem}
\usepackage{titlesec}
\usepackage[hidelinks]{hyperref}
\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlist[itemize]{leftmargin=1.2em,itemsep=1pt,topsep=3pt,parsep=0pt}
\titleformat{\section}{\large\bfseries}{}{0pt}{[\vspace{-6pt}\rule{\linewidth}{0.4pt}]}
\begin{document}
{\LARGE\bfseries Jordan Rivera}\\[2pt]
jordan.rivera@example.com $\cdot$ (555) 010-4477 $\cdot$ Seattle, WA $\cdot$ github.com/jordanrivera

\section*{Summary}
Backend engineer with eight years building reliable services and data pipelines. Ships small, measured changes and keeps operations simple.

\section*{Experience}
\textbf{Northwind Cloud} \hfill 2021 to Present\\
\textit{Staff Software Engineer}\\
\begin{itemize}
    \item Led the billing platform rewrite, cutting invoice failures by 42 percent and reducing support tickets by a third.
    \item Cut p95 checkout latency from 820 ms to 190 ms by splitting the monolith path and adding request coalescing.
    \item Mentored six engineers and introduced runbooks that shortened incident recovery from hours to minutes.
\end{itemize}

\textbf{Harbor Labs} \hfill 2017 to 2021\\
\textit{Senior Software Engineer}\\
\begin{itemize}
    \item Built the ingestion pipeline that processes 2 billion events a day with under one minute of end to end delay.
    \item Replaced a manual export process with a scheduled job, saving the operations team twenty hours a week.
    \item Added contract tests around the public API and reduced production rollbacks by half.
\end{itemize}

\section*{Projects}
\textbf{papertrail} \hfill 2023\\
Open source command line tool that diffs two LaTeX resumes and prints the changed lines. Used by 400 writers each month.

\section*{Skills}
\textbf{Languages:} TypeScript, Python, Go, SQL\\
\textbf{Systems:} PostgreSQL, Redis, Kafka, Docker, AWS\\
\textbf{Practice:} Incident response, load testing, schema design, technical writing

\section*{Education}
\textbf{University of Washington} \hfill 2013 to 2017\\
B.S. Computer Science
\end{document}`;
