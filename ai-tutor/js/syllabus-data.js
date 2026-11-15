// Syllabus for each board and class.
// To support another board or class, add it here: syllabusData["ICSE"][9] = { ... }
// Later this can be fetched from the server instead of being stored in the app.

var syllabusData = {
  CBSE: {
    10: {
      note: "Units follow the CBSE Class 10 (2026-27) structure; chapters are from the NCERT textbooks. Check cbse.gov.in for the latest official syllabus.",
      subjects: [
        {
          name: "Mathematics",
          units: [
            { name: "I. Number Systems", chapters: ["Real Numbers"] },
            { name: "II. Algebra", chapters: ["Polynomials", "Pair of Linear Equations in Two Variables", "Quadratic Equations", "Arithmetic Progressions"] },
            { name: "III. Coordinate Geometry", chapters: ["Coordinate Geometry"] },
            { name: "IV. Geometry", chapters: ["Triangles", "Circles"] },
            { name: "V. Trigonometry", chapters: ["Introduction to Trigonometry", "Some Applications of Trigonometry"] },
            { name: "VI. Mensuration", chapters: ["Areas Related to Circles", "Surface Areas and Volumes"] },
            { name: "VII. Statistics and Probability", chapters: ["Statistics", "Probability"] }
          ]
        },
        {
          name: "Science",
          units: [
            { name: "I. Chemical Substances: Nature and Behaviour", chapters: ["Chemical Reactions and Equations", "Acids, Bases and Salts", "Metals and Non-metals", "Carbon and its Compounds"] },
            { name: "II. World of Living", chapters: ["Life Processes", "Control and Coordination", "How do Organisms Reproduce?", "Heredity"] },
            { name: "III. Natural Phenomena", chapters: ["Light - Reflection and Refraction", "The Human Eye and the Colourful World"] },
            { name: "IV. Effects of Current", chapters: ["Electricity", "Magnetic Effects of Electric Current"] },
            { name: "V. Natural Resources", chapters: ["Our Environment"] }
          ]
        },
        {
          name: "English",
          units: [
            { name: "Reading Skills", chapters: ["Unseen passages (factual, discursive and literary)"] },
            { name: "Writing Skills with Grammar", chapters: ["Formal letter writing", "Analytical paragraph", "Grammar (tenses, modals, reported speech, determiners and more)"] },
            { name: "Language and Literature: First Flight", chapters: ["A Letter to God", "Nelson Mandela: Long Walk to Freedom", "Two Stories about Flying", "From the Diary of Anne Frank", "Glimpses of India", "Mijbil the Otter", "Madam Rides the Bus", "The Sermon at Benares", "The Proposal", "Poems: Dust of Snow, Fire and Ice, A Tiger in the Zoo, How to Tell Wild Animals, The Ball Poem, Amanda!, The Trees, Fog, The Tale of Custard the Dragon, For Anne Gregory"] },
            { name: "Language and Literature: Footprints Without Feet", chapters: ["A Triumph of Surgery", "The Thief's Story", "The Midnight Visitor", "A Question of Trust", "Footprints without Feet", "The Making of a Scientist", "The Necklace", "Bholi", "The Book That Saved the Earth"] }
          ]
        },
        {
          name: "Social Science",
          units: [
            { name: "History: India and the Contemporary World II", chapters: ["The Rise of Nationalism in Europe", "Nationalism in India", "The Making of a Global World", "The Age of Industrialisation", "Print Culture and the Modern World"] },
            { name: "Geography: Contemporary India II", chapters: ["Resources and Development", "Forest and Wildlife Resources", "Water Resources", "Agriculture", "Minerals and Energy Resources", "Manufacturing Industries", "Lifelines of National Economy"] },
            { name: "Political Science: Democratic Politics II", chapters: ["Power-sharing", "Federalism", "Gender, Religion and Caste", "Political Parties", "Outcomes of Democracy"] },
            { name: "Economics: Understanding Economic Development", chapters: ["Development", "Sectors of the Indian Economy", "Money and Credit", "Globalisation and the Indian Economy", "Consumer Rights"] }
          ]
        }
      ]
    }
  }
};

// Finds the syllabus for a student's board and class (or null if we don't have it yet)
function getSyllabus(board, grade) {
  if (syllabusData[board] && syllabusData[board][grade]) {
    return syllabusData[board][grade];
  }
  return null;
}
