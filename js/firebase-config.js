const firebaseConfig = {
  apiKey: "AIzaSyCLxBEEfoYtu4K0LEWXrtjY5Hsc0DQkhfY",
  authDomain: "toque-de-mestre.firebaseapp.com",
  projectId: "toque-de-mestre",
  storageBucket: "toque-de-mestre.firebasestorage.app",
  messagingSenderId: "910807753935",
  appId: "1:910807753935:web:c44cab8b78731570da03ba",
  measurementId: "G-L113Q62NS3"
};

// Inicializa Firebase
firebase.initializeApp(firebaseConfig);

// Referências globais
const db = firebase.firestore();
const auth = firebase.auth();
const storage = firebase.storage();

// Coleções Firestore
const COLECOES = {
  ALUNOS: 'alunos',
  PAGAMENTOS: 'pagamentos',
  NOTIFICACOES: 'notificacoes',
  HISTORICO: 'historico'
};