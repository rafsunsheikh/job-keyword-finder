// Curated skills dictionary. Each entry: [canonical name, aliases, options].
// Matching is case-insensitive on word-ish boundaries unless `cs: true`
// (case-sensitive) is set, which avoids false hits like "excel" (verb) or "R".
// `re` supplies a raw regex source when aliases aren't expressive enough.
//
// To add a skill, append it to the right category. Claude's weekly pass lists
// frequently mentioned skills that are missing here — see `additional_skills`
// in site/data/<keyword>.json — which is the easiest way to grow this list.

export const CATEGORIES = {
  "Programming & Query Languages": [
    ["Python"], ["Java", [], { re: "\\bJava\\b(?!\\s*Script)" }], ["JavaScript", ["JS"], { cs: true }],
    ["TypeScript"], ["C#", ["C Sharp"]], ["C++"], ["Go", ["Golang"], { re: "\\bGolang\\b|\\bGo(?= (?:developer|programming|language))" }],
    ["Rust", [], { cs: true }], ["Solidity"], ["SQL", ["T-SQL", "PL/SQL"]], ["R", [], { re: "(?<![\\w-])R(?=\\s*(?:,|/|and |or |programming|language|\\)|Studio))", cs: true }],
    ["PowerShell"], ["Bash", ["shell scripting"]], ["Scala"], ["Kotlin"], ["PHP"], ["Ruby"], ["DAX"], ["VBA"], ["SAS", [], { cs: true }],
  ],
  "Data & Analytics Tools": [
    ["Power BI", ["PowerBI"]], ["Tableau"], ["Excel", ["MS Excel", "Microsoft Excel"], { cs: true }], ["Looker"], ["Qlik", ["QlikView", "Qlik Sense"]],
    ["Snowflake"], ["Databricks"], ["Spark", ["Apache Spark", "PySpark"]], ["dbt", [], { cs: true }], ["Airflow"], ["Hadoop"],
    ["Alteryx"], ["SSIS"], ["SSRS"], ["SAP"], ["Salesforce"], ["Google Analytics", ["GA4"]], ["Pandas"], ["Jira"], ["Confluence"],
    ["Data modelling", ["data modeling"]], ["Data visualisation", ["data visualization"]], ["ETL", ["ELT"]], ["Data warehousing", ["data warehouse"]],
    ["Statistics", ["statistical analysis", "statistical modelling", "statistical modeling"]],
  ],
  "Cloud & Platforms": [
    ["AWS", ["Amazon Web Services"]], ["Azure", ["Microsoft Azure"]], ["GCP", ["Google Cloud"]], ["Kubernetes", ["K8s"]], ["Docker"],
    ["Terraform"], ["Ansible"], ["Linux"], ["Windows Server"], ["Active Directory", ["Entra ID", "Azure AD"]], ["Microsoft 365", ["Office 365", "M365", "O365"]],
    ["CI/CD", ["continuous integration"]], ["Git", ["GitHub", "GitLab"]], ["ServiceNow"], ["VMware"],
  ],
  "Security Tools & Practices": [
    ["SIEM"], ["Splunk"], ["Microsoft Sentinel", ["Azure Sentinel"]], ["CrowdStrike"], ["Defender", ["Microsoft Defender"]], ["QRadar"],
    ["EDR", ["XDR"]], ["SOC", ["security operations centre", "security operations center"]], ["Incident response"], ["Threat intelligence"],
    ["Threat hunting"], ["Vulnerability management", ["vulnerability assessment"]], ["Penetration testing", ["pen testing", "pentesting", "pentest"]],
    ["Firewalls", ["firewall", "Palo Alto", "Fortinet", "Check Point"]], ["IAM", ["identity and access management"]], ["PAM", ["privileged access"], { re: "\\bPAM\\b|[Pp]rivileged access", cs: true }],
    ["Zero Trust"], ["Network security"], ["Cloud security"], ["Application security", ["AppSec"]], ["DevSecOps"], ["Encryption", ["cryptography", "PKI"]],
    ["Security architecture"], ["Risk assessment", ["risk management"]], ["Digital forensics", ["forensics", "DFIR"]], ["OT security", ["OT/ICS", "SCADA"]],
    ["Burp Suite"], ["Nessus", ["Tenable"]], ["Wireshark"], ["MITRE ATT&CK", ["MITRE"]],
  ],
  "Security Frameworks & Compliance": [
    ["Essential Eight", ["Essential 8", "E8"]], ["ISO 27001", ["ISO/IEC 27001", "ISO27001"]], ["NIST", ["NIST CSF"]], ["ISM", ["Information Security Manual"], { cs: true }],
    ["IRAP"], ["PSPF"], ["CPS 234", ["CPS234"]], ["SOC 2", ["SOC2"]], ["PCI DSS", ["PCI-DSS", "PCI"]], ["GDPR"], ["Privacy Act"],
    ["Governance, risk & compliance", ["GRC", "governance risk and compliance"]], ["Audit", ["auditing"]], ["AML/CTF", ["AML", "anti-money laundering", "KYC"]],
  ],
  "Blockchain & Web3": [
    ["Ethereum", ["EVM"]], ["Smart contracts", ["smart contract"]], ["Web3", ["web3.js", "ethers.js"]], ["DeFi", ["decentralised finance", "decentralized finance"]],
    ["Hyperledger", ["Hyperledger Fabric"]], ["Bitcoin"], ["Solana"], ["NFT", ["NFTs"]], ["Hardhat", ["Foundry", "Truffle"]], ["Tokenisation", ["tokenization"]],
    ["Cryptocurrency", ["crypto", "digital assets"]], ["Consensus protocols", ["consensus mechanism", "proof of stake"]], ["Layer 2", ["L2", "rollups"]],
  ],
  "AI & Machine Learning": [
    ["Machine learning", ["ML"]], ["Deep learning"], ["NLP", ["natural language processing"]], ["Generative AI", ["GenAI", "Gen AI"]],
    ["LLMs", ["LLM", "large language model", "large language models"]], ["TensorFlow"], ["PyTorch"], ["scikit-learn", ["sklearn"]],
    ["Computer vision"], ["MLOps"], ["Prompt engineering"], ["RAG", ["retrieval augmented generation", "retrieval-augmented generation"], { cs: true }],
    ["Azure ML", ["Azure Machine Learning"]], ["SageMaker"], ["Predictive modelling", ["predictive modeling", "predictive analytics"]],
  ],
  "Engineering Practices": [
    ["APIs", ["API", "REST", "RESTful"], { cs: true }], ["Microservices"], ["Agile", ["Scrum", "Kanban"]], ["Automation", ["automate", "automated"]],
    ["Software testing", ["test automation", "unit testing", "automated testing", "software testing", "QA testing"], { re: "\\b(?:test automation|unit testing|automated testing|software testing|QA testing|quality assurance)\\b" }], ["System design", ["solution design", "solution architecture"]], ["Networking", ["TCP/IP", "DNS"]],
  ],
  "Business & Methods": [
    ["Stakeholder management", ["stakeholder engagement", "stakeholders"]], ["Requirements gathering", ["requirements elicitation", "business requirements", "requirements analysis"]],
    ["Process improvement", ["process mapping", "business process", "BPMN"]], ["User stories"], ["Project management"], ["Change management"],
    ["Dashboards & reporting", ["dashboards", "dashboard", "reporting tools"]], ["Financial analysis", ["financial modelling", "financial modeling", "forecasting"]],
    ["Business case", ["business cases"]], ["Vendor management"], ["Strategy", ["strategic planning"]], ["Product management", ["product owner"]],
  ],
  Certifications: [
    ["CISSP"], ["CISM"], ["CISA"], ["CRISC"], ["OSCP"], ["CEH", ["Certified Ethical Hacker"]], ["Security+", ["CompTIA Security+"]], ["GIAC", ["GCIH", "GSEC"]],
    ["CCSP"], ["AWS certification", ["AWS Certified"]], ["Azure certification", ["AZ-900", "AZ-104", "AZ-500", "SC-200"]], ["CBAP", ["CCBA", "IIBA"]],
    ["PMP", ["PRINCE2"]], ["ITIL"], ["CCNA", ["CCNP"]], ["CPA", ["CA ANZ", "Chartered Accountant"], { cs: true }],
  ],
  "Clearances & Work Rights": [
    ["Security clearance", ["AGSVA", "clearance"]], ["Baseline clearance", ["Baseline"], { cs: true }], ["NV1", ["Negative Vetting 1"]], ["NV2", ["Negative Vetting 2"]],
    ["PV clearance", ["Positive Vetting"], { re: "\\bPV\\b|Positive Vetting" }], ["Australian citizenship", ["Australian citizen", "Australian citizens"]],
    ["Working rights", ["work rights", "right to work", "permanent resident", "PR holder"]],
  ],
  "Soft Skills": [
    ["Communication", ["communicator", "communication skills"]], ["Problem solving", ["problem-solving"]], ["Analytical thinking", ["analytical skills", "analytical mindset"]],
    ["Attention to detail"], ["Teamwork", ["team player", "collaboration", "collaborative"]], ["Leadership"], ["Mentoring", ["coaching"]],
    ["Time management", ["prioritisation", "prioritization"]], ["Adaptability", ["adaptable", "fast-paced"]], ["Critical thinking"], ["Presentation skills", ["presenting"]],
    ["Customer focus", ["customer service", "client-facing"]], ["Stakeholder communication", ["translate technical", "non-technical"]],
  ],
};

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

// Compile once: [{ name, category, regex }]
export const SKILLS = Object.entries(CATEGORIES).flatMap(([category, entries]) =>
  entries.map(([name, aliases = [], opts = {}]) => {
    const source =
      opts.re ??
      `(?<![A-Za-z0-9])(?:${[name, ...aliases].map(escape).join("|")})(?![A-Za-z0-9+#])`;
    return { name, category, regex: new RegExp(source, opts.cs ? "" : "i") };
  }),
);
