export function getAtlasConnectionString(connectionString = process.env.MONGODB_URI) {
  const uri = typeof connectionString === "string" ? connectionString.trim() : "";
  const scheme = uri.match(/^mongodb(?:\+srv)?:\/\//i);
  if (!scheme) {
    throw new Error("MONGODB_URI must be set to a MongoDB Atlas connection string.");
  }

  const authority = uri.slice(scheme[0].length).split(/[/?#]/, 1)[0];
  const hosts = authority.slice(authority.lastIndexOf("@") + 1).split(",");
  const isAtlasHost = hosts.length > 0 && hosts.every((host) => {
    const hostname = host.startsWith("[")
      ? host.slice(1).split("]")[0]
      : host.split(":")[0];
    return hostname.toLowerCase().endsWith(".mongodb.net");
  });

  if (!isAtlasHost) {
    throw new Error("MONGODB_URI must point to a MongoDB Atlas host ending in .mongodb.net.");
  }
  return uri;
}
