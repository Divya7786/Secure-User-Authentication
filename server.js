import express from 'express';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-key-change-in-env';
const DB_PATH = process.env.DB_PATH || 'auth.db';

// Ensure DB directory exists if nested
const db = new Database(DB_PATH);

// Initialize DB schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Helper to seed users
function seedDatabase() {
  const userCountStmt = db.prepare('SELECT COUNT(*) as count FROM users');
  const { count } = userCountStmt.get();

  if (count === 0) {
    console.log('Seeding initial users...');
    const insertStmt = db.prepare(`
      INSERT INTO users (username, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `);

    // Hashing seed passwords
    const adminHash = bcrypt.hashSync('AdminPass123!', 12);
    const userHash = bcrypt.hashSync('UserPass123!', 12);

    insertStmt.run('admin', 'admin@secureauth.com', adminHash, 'admin');
    insertStmt.run('user', 'user@secureauth.com', userHash, 'user');
    console.log('Seeding complete. Accounts initialized:');
    console.log(' - Admin: admin / AdminPass123!');
    console.log(' - User:  user / UserPass123!');
  }
}
seedDatabase();

// Express configuration
app.use(express.json());
app.use(cookieParser());

// Bypass Localtunnel interstitial page for all responses
// This sets the required header so visitors skip the IP-address prompt
app.use((req, res, next) => {
  res.setHeader('Bypass-Tunnel-Reminder', 'true');
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

// Middlewares

// Verify JWT from HttpOnly Cookie
const authenticateToken = (req, res, next) => {
  const token = req.cookies.token;

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: No token provided' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    
    // Double check user still exists in database
    const userStmt = db.prepare('SELECT id, username, email, role FROM users WHERE id = ?');
    const user = userStmt.get(decoded.id);

    if (!user) {
      res.clearCookie('token');
      return res.status(401).json({ error: 'Unauthorized: User no longer exists' });
    }

    req.user = user;
    next();
  } catch (err) {
    res.clearCookie('token');
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }
};

// Check User Role
const requireRole = (role) => {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ error: 'Forbidden: Insufficient privileges' });
    }
    next();
  };
};

// Authentication API Routes

// Register new user
app.post('/api/auth/register', (req, res) => {
  const { username, email, password } = req.body;

  // 1. Basic sanitization and completeness check
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'All fields (username, email, password) are required' });
  }

  const trimmedUsername = username.trim();
  const trimmedEmail = email.trim().toLowerCase();

  // 2. Format validation
  // Username: 3-20 chars, alphanumeric + underscores
  const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
  if (!usernameRegex.test(trimmedUsername)) {
    return res.status(400).json({ 
      error: 'Username must be 3-20 characters long and contain only letters, numbers, and underscores.' 
    });
  }

  // Email validation regex
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(trimmedEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  // Password strength validation: min 8 chars, 1 upper, 1 lower, 1 digit, 1 special char
  const passwordRegex = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_]).{8,}$/;
  if (!passwordRegex.test(password)) {
    return res.status(400).json({ 
      error: 'Password must be at least 8 characters long and contain an uppercase letter, lowercase letter, number, and special character.' 
    });
  }

  try {
    // 3. Check for existing users (username or email)
    const checkUserStmt = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?');
    const existing = checkUserStmt.get(trimmedUsername, trimmedEmail);

    if (existing) {
      return res.status(409).json({ error: 'Username or email address is already registered.' });
    }

    // 4. Hash password and insert
    const passwordHash = bcrypt.hashSync(password, 12);
    const insertStmt = db.prepare(`
      INSERT INTO users (username, email, password_hash, role)
      VALUES (?, ?, ?, 'user')
    `);
    
    const info = insertStmt.run(trimmedUsername, trimmedEmail, passwordHash);
    const userId = info.lastInsertRowid;

    // Fetch new user info to construct JWT payload safely
    const newUser = { id: userId, username: trimmedUsername, email: trimmedEmail, role: 'user' };

    // 5. Generate JWT and Set Cookie
    const token = jwt.sign(
      { id: newUser.id, username: newUser.username, role: newUser.role },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 2 * 60 * 60 * 1000 // 2 hours
    });

    return res.status(201).json({
      message: 'Registration successful',
      user: newUser
    });

  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({ error: 'Internal server error during registration.' });
  }
});

// User login
app.post('/api/auth/login', (req, res) => {
  const { identifier, password } = req.body;

  if (!identifier || !password) {
    return res.status(400).json({ error: 'Username/Email and Password are required.' });
  }

  const trimmedIdentifier = identifier.trim();

  try {
    // Look up user by username or email
    const findUserStmt = db.prepare('SELECT * FROM users WHERE username = ? OR email = ?');
    const user = findUserStmt.get(trimmedIdentifier, trimmedIdentifier.toLowerCase());

    // Validate user and password hash
    // We use a generic message to prevent username harvesting/enumeration
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid username/email or password.' });
    }

    // Create JWT token
    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    // Set cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 2 * 60 * 60 * 1000 // 2 hours
    });

    return res.status(200).json({
      message: 'Login successful',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal server error during login.' });
  }
});

// User logout
app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('token');
  return res.status(200).json({ message: 'Logged out successfully.' });
});

// Check auth state & retrieve session profile
app.get('/api/auth/me', authenticateToken, (req, res) => {
  return res.status(200).json({ user: req.user });
});


// Admin API Routes (Protected)

// List all users
app.get('/api/admin/users', authenticateToken, requireRole('admin'), (req, res) => {
  try {
    const usersStmt = db.prepare('SELECT id, username, email, role, created_at FROM users ORDER BY created_at DESC');
    const users = usersStmt.all();
    return res.status(200).json({ users });
  } catch (error) {
    console.error('Admin user fetch error:', error);
    return res.status(500).json({ error: 'Internal server error fetching users list.' });
  }
});

// Update a user's role
app.put('/api/admin/users/:id/role', authenticateToken, requireRole('admin'), (req, res) => {
  const targetId = parseInt(req.params.id, 10);
  const { role } = req.body;

  if (isNaN(targetId)) {
    return res.status(400).json({ error: 'Invalid user ID.' });
  }

  if (role !== 'user' && role !== 'admin') {
    return res.status(400).json({ error: 'Role must be either "user" or "admin".' });
  }

  try {
    // Check if target user exists
    const findStmt = db.prepare('SELECT id, role, username FROM users WHERE id = ?');
    const targetUser = findStmt.get(targetId);

    if (!targetUser) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // Prevent admin from changing their own role (avoiding self-demotion and lockouts)
    if (targetId === req.user.id) {
      return res.status(400).json({ error: 'You cannot change your own role to prevent lockouts.' });
    }

    const updateStmt = db.prepare('UPDATE users SET role = ? WHERE id = ?');
    updateStmt.run(role, targetId);

    console.log(`Admin ${req.user.username} changed role of user ${targetUser.username} to ${role}`);
    return res.status(200).json({ message: `Successfully updated user role to ${role}.` });

  } catch (error) {
    console.error('Admin role update error:', error);
    return res.status(500).json({ error: 'Internal server error updating user role.' });
  }
});

// Delete a user
app.delete('/api/admin/users/:id', authenticateToken, requireRole('admin'), (req, res) => {
  const targetId = parseInt(req.params.id, 10);

  if (isNaN(targetId)) {
    return res.status(400).json({ error: 'Invalid user ID.' });
  }

  try {
    const findStmt = db.prepare('SELECT id, username FROM users WHERE id = ?');
    const targetUser = findStmt.get(targetId);

    if (!targetUser) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // Prevent admin from deleting themselves
    if (targetId === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own admin account.' });
    }

    const deleteStmt = db.prepare('DELETE FROM users WHERE id = ?');
    deleteStmt.run(targetId);

    console.log(`Admin ${req.user.username} deleted user ${targetUser.username}`);
    return res.status(200).json({ message: `Successfully deleted user account ${targetUser.username}.` });

  } catch (error) {
    console.error('Admin delete user error:', error);
    return res.status(500).json({ error: 'Internal server error deleting user.' });
  }
});

// Serve frontend SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start Server
app.listen(PORT, () => {
  console.log(`Secure Auth server running at http://localhost:${PORT}`);
});
