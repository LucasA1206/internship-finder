import React from "react";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { MasterProfile } from "@/lib/profile";
import type { TailoredResumeSelection } from "@/lib/resume/tailor";

const styles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 24,
    paddingHorizontal: 34,
    fontSize: 9.5,
    fontFamily: "Helvetica",
    color: "#111827",
    lineHeight: 1.35,
  },
  header: {
    borderBottomWidth: 1,
    borderBottomColor: "#D1D5DB",
    paddingBottom: 6,
    marginBottom: 8,
  },
  name: { fontSize: 17, fontWeight: 700, marginBottom: 2 },
  contact: { fontSize: 8.8, color: "#4B5563" },
  sectionTitle: {
    fontSize: 10,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    color: "#1F2937",
    borderBottomWidth: 0.75,
    borderBottomColor: "#E5E7EB",
    marginTop: 8,
    marginBottom: 4,
    paddingBottom: 2,
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  bold: { fontWeight: 700 },
  muted: { color: "#4B5563", fontSize: 8.8 },
  bullet: { marginLeft: 10, marginTop: 1.5 },
  block: { marginBottom: 5 },
});

function ResumeDoc({
  profile,
  tailored,
}: {
  profile: MasterProfile;
  tailored: TailoredResumeSelection;
}) {
  return (
    <Document title={`${profile.identity.name} - Resume`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.name}>{profile.identity.name}</Text>
          <Text style={styles.contact}>
            {profile.identity.phone} | {profile.identity.email} | {profile.identity.github} |{" "}
            {profile.identity.location} ({profile.identity.work_rights})
          </Text>
        </View>

        <Text>{tailored.summaryLine}</Text>

        <Text style={styles.sectionTitle}>Projects</Text>
        {tailored.projects.map((p) => (
          <View key={p.id} style={styles.block}>
            <View style={styles.rowBetween}>
              <Text style={styles.bold}>{p.name}</Text>
              {p.url ? <Text style={styles.muted}>{p.url}</Text> : null}
            </View>
            {p.bullets.map((b) => (
              <Text key={b.id} style={styles.bullet}>
                • {b.text}
              </Text>
            ))}
          </View>
        ))}

        <Text style={styles.sectionTitle}>Experience</Text>
        {tailored.experience.map((e) => (
          <View key={e.id} style={styles.block}>
            <View style={styles.rowBetween}>
              <Text style={styles.bold}>
                {e.title} — {e.company}
              </Text>
              <Text style={styles.muted}>{e.dates}</Text>
            </View>
            {e.bullets.map((b) => (
              <Text key={b.id} style={styles.bullet}>
                • {b.text}
              </Text>
            ))}
          </View>
        ))}

        <Text style={styles.sectionTitle}>Education</Text>
        {tailored.education.map((ed) => (
          <View key={ed.id} style={styles.block}>
            <View style={styles.rowBetween}>
              <Text style={styles.bold}>
                {ed.credential} — {ed.institution}
              </Text>
              <Text style={styles.muted}>{ed.dates}</Text>
            </View>
            {ed.bullets.map((b) => (
              <Text key={b.id} style={styles.bullet}>
                • {b.text}
              </Text>
            ))}
          </View>
        ))}

        <Text style={styles.sectionTitle}>Awards & Technical Skills</Text>
        {tailored.awards.map((a) => (
          <Text key={a.id} style={styles.bullet}>
            • {a.title} ({a.year})
          </Text>
        ))}
        <Text style={{ marginTop: 4 }}>
          <Text style={styles.bold}>Skills: </Text>
          {tailored.skills.join(", ")}
        </Text>
      </Page>
    </Document>
  );
}

export async function renderResumePdfBuffer(
  profile: MasterProfile,
  tailored: TailoredResumeSelection
): Promise<Buffer> {
  return renderToBuffer(<ResumeDoc profile={profile} tailored={tailored} />);
}
