import { 
  collection, 
  doc, 
  setDoc, 
  addDoc, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  serverTimestamp,
  Timestamp,
  deleteDoc,
  updateDoc
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreUtils';

export interface ChatSession {
  id: string;
  ownerId: string;
  title: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: Timestamp;
  imageUrls?: string[];
  fileNames?: string[];
}

export const chatService = {
  // Sessions
  createSession: async (userId: string, title: string) => {
    try {
      const docRef = await addDoc(collection(db, 'sessions'), {
        ownerId: userId,
        title,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'sessions');
    }
  },

  getSessions: (userId: string, callback: (sessions: ChatSession[]) => void) => {
    const q = query(
      collection(db, 'sessions'),
      where('ownerId', '==', userId),
      orderBy('updatedAt', 'desc')
    );

    return onSnapshot(q, (snapshot) => {
      const sessions = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as ChatSession[];
      callback(sessions);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'sessions');
    });
  },

  deleteSession: async (sessionId: string) => {
    try {
      await deleteDoc(doc(db, 'sessions', sessionId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `sessions/${sessionId}`);
    }
  },

  // Messages
  addMessage: async (sessionId: string, message: Omit<ChatMessage, 'id' | 'timestamp'>) => {
    try {
      const sessionRef = doc(db, 'sessions', sessionId);
      const messageColRef = collection(sessionRef, 'messages');
      
      await addDoc(messageColRef, {
        ...message,
        timestamp: serverTimestamp()
      });

      // Update session's updatedAt
      await updateDoc(sessionRef, {
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `sessions/${sessionId}/messages`);
    }
  },

  getMessages: (sessionId: string, callback: (messages: ChatMessage[]) => void) => {
    const q = query(
      collection(db, 'sessions', sessionId, 'messages'),
      orderBy('timestamp', 'asc')
    );

    return onSnapshot(q, (snapshot) => {
      const messages = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as ChatMessage[];
      callback(messages);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `sessions/${sessionId}/messages`);
    });
  }
};
