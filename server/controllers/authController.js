// Registers accounts and issues short-lived bearer tokens for valid credentials.
import BloodBank from "../models/BloodBank.js";
import User, { canonicalUserRole, normalizeUserRole } from "../models/User.js";
import { createAccessToken } from "../middleware/authMiddleware.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { asyncHandler, HttpError, requireText } from "../utils/http.js";
import { normalizeCity } from "../utils/city.js";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\+?[0-9\s().-]{7,30}$/;

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: normalizeUserRole(user.role),
    phone: user.phone,
    organizationName: user.organizationName,
    city: user.city,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export const registerUser = asyncHandler(async (req, res) => {
  const role = canonicalUserRole(req.body.role);
  const name = requireText(req.body.name, "Name", 120);
  const organizationName = requireText(req.body.organizationName, "Organization name", 160);
  const city = normalizeCity(requireText(req.body.city, "City", 100));
  const email = requireText(req.body.email, "Email", 254).toLowerCase();
  const phone = requireText(req.body.phone, "Phone", 30);
  const password = req.body.password;

  if (!emailPattern.test(email)) throw new HttpError(400, "Enter a valid email address.");
  if (!phonePattern.test(phone)) throw new HttpError(400, "Enter a valid phone number.");
  if (!role) throw new HttpError(400, "Role must be Admin or HospitalRequester.");
  if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new HttpError(400, "Password must be at least 8 characters and no more than 72 bytes.");
  }
  if (await User.exists({ email })) throw new HttpError(409, "Email already registered");

  const user = new User({
    name,
    email,
    role,
    phone,
    organizationName,
    city,
    passwordHash: await hashPassword(password),
  });

  let createdBloodBank;
  if (role === "Admin") {
    const bankName = requireText(req.body.bloodBankName, "Blood bank name", 160);
    const address = requireText(req.body.address, "Blood bank address", 300);
    createdBloodBank = new BloodBank({
      name: bankName,
      address,
      city,
      phone,
      adminUserId: user._id,
    });
    await createdBloodBank.save();
  }

  try {
    await user.save();
  } catch (error) {
    if (createdBloodBank) await BloodBank.deleteOne({ _id: createdBloodBank._id });
    if (error.code === 11000 && (error.keyPattern?.email || error.keyValue?.email)) {
      throw new HttpError(409, "Email already registered");
    }
    throw error;
  }

  res.status(201).json({
    token: createAccessToken(user),
    user: publicUser(user),
    ...(createdBloodBank ? { bloodBank: { id: createdBloodBank.id, name: createdBloodBank.name } } : {}),
  });
});

export const loginUser = asyncHandler(async (req, res) => {
  const email = requireText(req.body.email, "Email", 254).toLowerCase();
  const password = req.body.password;
  if (typeof password !== "string" || !password) throw new HttpError(400, "Password is required.");
  if (!emailPattern.test(email)) throw new HttpError(400, "Enter a valid email address.");

  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new HttpError(401, "Incorrect email or password.");
  }

  const storedRole = canonicalUserRole(user.role);
  if (!storedRole) throw new HttpError(403, "This account has an invalid role.");
  if (!user.passwordHash.startsWith("$2") || user.role !== storedRole) {
    if (!user.passwordHash.startsWith("$2")) user.passwordHash = await hashPassword(password);
    user.role = storedRole;
    await user.save();
  }

  res.json({ token: createAccessToken(user), user: publicUser(user) });
});

export const getCurrentUser = asyncHandler(async (req, res) => {
  let bloodBank;
  if (normalizeUserRole(req.user.role) === "admin") {
    bloodBank = await BloodBank.findOne({ adminUserId: req.user._id }).select("_id name");
  }
  res.json({
    user: publicUser(req.user),
    ...(bloodBank ? { bloodBank: { id: bloodBank.id, name: bloodBank.name } } : {}),
  });
});
